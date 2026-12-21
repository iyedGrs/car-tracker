// API tests on the real migrations, with node:sqlite standing in for D1 and the fake maps provider.
import { readdirSync, readFileSync } from "node:fs";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { TripDay, TripHistory } from "../shared/trip-types";
import app from "./index";

const MIGRATIONS = readdirSync("migrations").sort().map((f) => readFileSync(`migrations/${f}`, "utf8"));

function d1(db: DatabaseSync) {
  const statement = (sql: string, args: SQLInputValue[] = []) => ({
    bind: (...next: SQLInputValue[]) => statement(sql, next),
    all: async () => ({ results: db.prepare(sql).all(...args) }),
    first: async () => db.prepare(sql).get(...args) ?? null,
    run: async () => {
      const r = db.prepare(sql).run(...args);
      return { meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } };
    },
  });
  return {
    prepare: (sql: string) => statement(sql),
    batch: async (list: ReturnType<typeof statement>[]) => {
      for (const s of list) await s.run();
    },
  };
}

let env: Record<string, unknown>;
const call = async <T = { ok: true }>(path: string, method = "GET", payload?: unknown) => {
  const res = await app.request(`/api${path}`, { method, body: payload ? JSON.stringify(payload) : undefined }, env);
  return { status: res.status, body: (await res.json()) as T };
};
const day = async (date = "2027-01-04") => (await call<TripDay>(`/trips/day?date=${date}`)).body;
const place = async (name: string, lat: number, saved = true) =>
  (await call<{ id: number }>("/trips/places", "POST", { name, lat, lon: 10.18, saved })).body.id;
/** Tunisia is UTC+1. */
const at = (local: string) => vi.setSystemTime(new Date(`${local}:00+01:00`));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  at("2027-01-04T06:00");
  const db = new DatabaseSync(":memory:");
  for (const sql of MIGRATIONS) db.exec(sql);
  env = { DB: d1(db), DEV_USER_EMAIL: "a@test.local", ALLOWED_EMAILS: "a@test.local", MAP_PROVIDER: "fake" };
});
afterEach(() => vi.useRealTimers());

async function setUp() {
  const home = await place("Home", 36.8);
  const work = await place("Work", 36.85);
  const cafe = await place("Café", 36.87, false);
  await call("/trips/stops", "POST", { date: "2027-01-04", time: "08:00", place_id: work });
  await call("/trips/stops", "POST", { date: "2027-01-04", time: "18:00", place_id: home });
  return { home, work, cafe };
}

describe("trips API", () => {
  it("requires sign-in", async () => {
    env.DEV_USER_EMAIL = undefined;
    expect((await call("/trips/day")).status).toBe(401);
  });

  it("starts from the first saved place and hides one-off places", async () => {
    await setUp();
    const d = await day();
    expect(d.start_place?.name).toBe("Home");
    expect(d.places.map((p) => p.name)).toEqual(["Home", "Work"]);
    expect(d.stops.map((s) => [s.time, s.place.name, s.km])).toEqual([["08:00", "Work", 7.2], ["18:00", "Home", 7.2]]);
    expect(d.stops[0]!.delay_s).toBeGreaterThan(0); // rush hour
  });

  it("recomputes what follows when a stop is added, then cancelled", async () => {
    const { cafe } = await setUp();
    await call("/trips/stops", "POST", { date: "2027-01-04", time: "12:00", place_id: cafe });
    let d = await day();
    expect(d.stops.map((s) => s.km)).toEqual([7.2, 2.9, 10.1]);
    await call(`/trips/stops/${d.stops[1]!.id}`, "PUT", { cancelled: true });
    d = await day();
    expect(d.stops[2]!.km).toBe(7.2);
    expect(d.summary.day_km).toBe(14.4);
  });

  it("swaps two stops' times", async () => {
    await setUp();
    const [a, b] = (await day()).stops;
    await call("/trips/swap", "POST", { a: a!.id, b: b!.id });
    expect((await day()).stops.map((s) => [s.time, s.place.name, s.km])).toEqual([["08:00", "Home", 0], ["18:00", "Work", 7.2]]);
  });

  it("adds done trips to the km everywhere, and a typed number replaces the estimate", async () => {
    await setUp();
    at("2027-01-04T20:00");
    expect((await day()).summary).toMatchObject({ current_km: 140_014, estimated: true });
    const reminders = (await call<{ current_km: number; real_km: number }>("/maintenance/reminders")).body;
    expect(reminders).toMatchObject({ current_km: 140_014, real_km: 140_000 });
    await call("/maintenance/odometer", "POST", { date: "2027-01-04", km: 140_010 });
    expect((await day()).summary).toMatchObject({ current_km: 140_010, estimated: false });
  });

  it("tracks fuel from the range on the display and warns to refill", async () => {
    await setUp();
    expect((await day()).summary.fuel_left_l).toBeNull();
    await call("/trips/fuel-level", "POST", { range_km: 130 }); // 9.5 L at 7.3 L/100 km
    expect((await day()).summary).toMatchObject({
      fuel_left_l: 9.5, range_left_km: 130, remaining_km: 14.4, after_plan_l: 8.4, refill: true,
    });
  });

  it("keeps the level seen before a fill-up, and drops it with the fill-up", async () => {
    await setUp();
    const fill = { filled_at: "2027-01-04T05:30", odometer_km: 140_000, amount_dt: 25.25, full_tank: false, station: null, liters: null, paid_by: null, range_km: 100 };
    const { id } = (await call<{ id: number }>("/fuel", "POST", fill)).body;
    expect((await day()).summary.fuel_left_l).toBe(17.3); // 7.3 L seen + 10 L added
    await call(`/fuel/${id}`, "DELETE");
    expect((await day()).summary.fuel_left_l).toBeNull();
  });

  it("reuses the last figures when the maps service is down, and accepts typed km", async () => {
    const { work, cafe } = await setUp();
    env.MAP_PROVIDER = "tomtom"; // no key: every call fails
    await call("/trips/stops", "POST", { date: "2027-01-05", time: "08:00", place_id: work });
    await call("/trips/stops", "POST", { date: "2027-01-05", time: "12:00", place_id: cafe });
    let d = await day("2027-01-05");
    expect(d.stops.map((s) => [s.km, s.source])).toEqual([[7.2, "reused"], [null, null]]);
    await call(`/trips/stops/${d.stops[1]!.id}`, "PUT", { km: 3 });
    d = await day("2027-01-05");
    expect(d.stops[1]).toMatchObject({ km: 3, source: "manual", duration_s: 360 });
    expect((await call("/trips/search?q=lac")).status).toBe(502);
  });

  it("starts from another saved place once Home is removed", async () => {
    const { home, work } = await setUp();
    await call(`/trips/places/${home}`, "DELETE");
    expect((await call("/trips/stops", "POST", { date: "2027-01-06", time: "08:00", place_id: work })).status).toBe(201);
    expect((await day("2027-01-06")).start_place?.name).toBe("Work");
  });

  it("counts unlogged km over the last 30 days only", async () => {
    await setUp();
    at("2027-01-04T20:00");
    await call("/maintenance/odometer", "POST", { date: "2027-01-04", km: 140_100 });
    expect((await day()).summary.unlogged_km).toBe(86); // 100 driven, 14.4 logged
    at("2027-03-01T08:00");
    expect((await day()).summary.unlogged_km).toBe(0);
  });

  it("warns about a number that goes backwards, and saves it when forced", async () => {
    await call("/maintenance/odometer", "POST", { date: "2027-01-04", km: 140_200 });
    at("2027-01-04T07:00");
    const low = { date: "2027-01-04", km: 140_100 };
    const res = await call<{ conflict: { km: number } }>("/maintenance/odometer", "POST", low);
    expect([res.status, res.body.conflict.km]).toEqual([409, 140_200]);
    expect((await call("/maintenance/odometer?force=1", "POST", low)).status).toBe(201);
  });

  it("lists, corrects and deletes odometer entries", async () => {
    await call("/maintenance/odometer", "POST", { date: "2027-01-04", km: 140_200 });
    type List = { current_km: number; entries: { kind: string; id: number; km: number }[] };
    const list = async () => (await call<List>("/odometer")).body;
    const reading = (await list()).entries.find((e) => e.kind === "reading")!;
    expect((await call(`/odometer/reading/${reading.id}`, "PUT", { km: 139_000 })).status).toBe(409);
    await call(`/odometer/reading/${reading.id}`, "PUT", { km: 140_150 });
    expect((await list()).current_km).toBe(140_150);
    await call(`/odometer/reading/${reading.id}`, "DELETE");
    expect((await list()).current_km).toBe(140_000);
    expect((await list()).entries.map((e) => e.kind)).toEqual(["purchase"]);
  });

  it("shows where the fuel went", async () => {
    await setUp();
    at("2027-01-04T20:00");
    const h = (await call<TripHistory>("/trips/history")).body;
    expect(h.km).toBe(14.4);
    expect(h.fuel_l).toBe(1.05);
    expect(h.by_place.map((p) => p.name).sort()).toEqual(["Home", "Work"]);
    expect(h.by_time.map((t) => t.slot).sort()).toEqual(["evening", "morning"]);
  });
});
