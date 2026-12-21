import { Hono } from "hono";
import { BASELINE_L_PER_100KM, computeStats, round } from "../shared/fuel";
import { TANK_CAPACITY_L } from "../shared/tank";
import {
  departureForRouting, fuelLeft, isDone, refillNeeded, splitFuel, tunisNow, unloggedKm,
  type FillPoint, type LevelPoint,
} from "../shared/trips";
import type { Place, TripDay, TripHistory, TripStop } from "../shared/trip-types";
import type { FuelFill, User } from "../shared/types";
import { mapProvider, type MapsEnv } from "./maps";
import { loadOdometer } from "./odometer";

interface Env extends MapsEnv {
  DB: D1Database;
}

/** Mounted under /api/trips, after the sign-in middleware of the main app. */
export const trips = new Hono<{ Bindings: Env; Variables: { user: User } }>();

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const isDate = (v: unknown): v is string => typeof v === "string" && DATE.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`));
const isTime = (v: unknown): v is string => typeof v === "string" && TIME.test(v);
const isId = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v > 0;
const num = (v: unknown, min: number, max: number): v is number => typeof v === "number" && v >= min && v <= max;
const body = async (req: { json: () => Promise<unknown> }) => ((await req.json().catch(() => null)) ?? {}) as Record<string, unknown>;

interface PlaceRow { id: number; name: string; lat: number; lon: number; saved: number; is_home: number }
interface StopRow {
  id: number; depart_at: string; place_id: number; origin_place_id: number | null; routed_at: string | null;
  km: number | null; duration_s: number | null; delay_s: number | null; cancelled: number;
  source: TripStop["source"]; geometry: string | null;
}

/** Unlogged km and the history look this far back. */
const HISTORY_DAYS = 30;
const historyStart = (now: string) =>
  `${new Date(Date.parse(`${now.slice(0, 10)}T00:00:00Z`) - (HISTORY_DAYS - 1) * 86_400_000).toISOString().slice(0, 10)}T00:00`;
const recentUnlogged = (odo: Awaited<ReturnType<typeof loadOdometer>>, now: string) =>
  unloggedKm(odo.readings, odo.stops, historyStart(now));

const toPlace = (r: PlaceRow): Place => ({ ...r, saved: !!r.saved, is_home: !!r.is_home });
const allPlaces = async (db: D1Database) =>
  (await db.prepare("SELECT id, name, lat, lon, saved, is_home FROM places ORDER BY id").all<PlaceRow>()).results.map(toPlace);
const stopsOf = async (db: D1Database, date: string) =>
  (await db.prepare("SELECT * FROM trip_stops WHERE substr(depart_at, 1, 10) = ? ORDER BY depart_at, id").bind(date).all<StopRow>()).results;

/** The day's chosen start, else Home, else the first saved place. */
async function startPlaceId(db: D1Database, date: string): Promise<number | null> {
  const day = await db.prepare("SELECT start_place_id FROM trip_days WHERE date = ?").bind(date).first<{ start_place_id: number }>();
  if (day) return day.start_place_id;
  return (await db.prepare("SELECT id FROM places WHERE saved = 1 ORDER BY is_home DESC, id LIMIT 1").first<{ id: number }>())?.id ?? null;
}

const stopById = async (db: D1Database, id: string) =>
  /^\d+$/.test(id) ? db.prepare("SELECT * FROM trip_stops WHERE id = ?").bind(Number(id)).first<StopRow>() : null;

interface Figures {
  km: number | null;
  duration_s: number | null;
  delay_s: number | null;
  geometry: string | null;
  source: TripStop["source"];
}

/** Asks the maps service; when it fails, reuses the last figures of the same journey. */
async function figuresFor(env: Env, from: Place, to: Place, stop: StopRow): Promise<Figures> {
  if (from.id === to.id) return { km: 0, duration_s: 0, delay_s: 0, geometry: null, source: "provider" };
  try {
    const r = await mapProvider(env).route(from, to, departureForRouting(stop.depart_at, tunisNow()));
    return { km: r.km, duration_s: r.duration_s, delay_s: r.delay_s, geometry: JSON.stringify(r.geometry), source: "provider" };
  } catch (e) {
    console.error("route failed", e instanceof Error ? e.message : e);
    const last = await env.DB
      .prepare("SELECT km, duration_s, delay_s, geometry FROM trip_stops WHERE origin_place_id = ? AND place_id = ? AND km IS NOT NULL AND id != ? ORDER BY depart_at DESC LIMIT 1")
      .bind(from.id, to.id, stop.id)
      .first<Omit<Figures, "source">>();
    return last ? { ...last, source: "reused" } : { km: null, duration_s: null, delay_s: null, geometry: null, source: null };
  }
}

/**
 * Brings the figures of a day up to date: each stop starts where the previous kept stop ended,
 * and is asked again when that origin or its time changed.
 */
async function reroute(env: Env, date: string) {
  const db = env.DB;
  const start = await startPlaceId(db, date);
  if (start === null) return;
  const places = new Map((await allPlaces(db)).map((p) => [p.id, p]));
  let origin = start;
  for (const stop of await stopsOf(db, date)) {
    if (stop.cancelled) continue;
    const from = origin;
    origin = stop.place_id;
    if (stop.origin_place_id === from && stop.km !== null && (stop.source === "manual" || stop.routed_at === stop.depart_at)) continue;
    const f = await figuresFor(env, places.get(from)!, places.get(stop.place_id)!, stop);
    await db
      .prepare("UPDATE trip_stops SET origin_place_id = ?, routed_at = ?, km = ?, duration_s = ?, delay_s = ?, geometry = ?, source = ? WHERE id = ?")
      .bind(from, stop.depart_at, f.km, f.duration_s, f.delay_s, f.geometry, f.source, stop.id)
      .run();
  }
}

async function fuelState(db: D1Database) {
  const [fills, levels] = await Promise.all([
    db.prepare("SELECT filled_at, odometer_km, amount_dt, liters, full_tank FROM fuel_fills").all<Omit<FuelFill, "full_tank"> & { full_tank: number }>(),
    db.prepare("SELECT recorded_at, odometer_km, liters FROM fuel_levels ORDER BY id").all<LevelPoint>(),
  ]);
  const list = fills.results.map((f) => ({ ...f, full_tank: !!f.full_tank }));
  const rate = computeStats(list).avg_l_per_100km ?? BASELINE_L_PER_100KM;
  return { fills: list as FillPoint[], levels: levels.results, rate };
}

/** Km planned and not yet driven, from now through `date` (at least today). */
async function kmAhead(db: D1Database, date: string, now: string): Promise<number> {
  const today = now.slice(0, 10);
  const { results } = await db
    .prepare("SELECT depart_at, km, duration_s, cancelled FROM trip_stops WHERE cancelled = 0 AND substr(depart_at, 1, 10) >= ? AND substr(depart_at, 1, 10) <= ?")
    .bind(today, date > today ? date : today)
    .all<StopRow>();
  return results.filter((r) => !isDone({ ...r, cancelled: false }, now)).reduce((sum, r) => sum + (r.km ?? 0), 0);
}

async function loadDay(db: D1Database, date: string): Promise<TripDay> {
  const now = tunisNow();
  const [places, rows, startId, odo, fuel, planned] = await Promise.all([
    allPlaces(db), stopsOf(db, date), startPlaceId(db, date), loadOdometer(db, now), fuelState(db), kmAhead(db, date, now),
  ]);
  const byId = new Map(places.map((p) => [p.id, p]));
  const stops: TripStop[] = rows.map((r) => ({
    id: r.id,
    time: r.depart_at.slice(11, 16),
    place: byId.get(r.place_id)!,
    km: r.km,
    duration_s: r.duration_s,
    delay_s: r.delay_s,
    cancelled: !!r.cancelled,
    done: isDone({ ...r, cancelled: !!r.cancelled }, now),
    source: r.source,
    geometry: r.geometry ? (JSON.parse(r.geometry) as [number, number][]) : null,
  }));
  const left = fuelLeft(fuel.fills, fuel.levels, odo.current_km, fuel.rate);

  return {
    date,
    today: now.slice(0, 10),
    start_place: startId === null ? null : (byId.get(startId) ?? null),
    places: places.filter((p) => p.saved),
    stops,
    summary: {
      day_km: round(stops.filter((s) => !s.cancelled).reduce((sum, s) => sum + (s.km ?? 0), 0), 1),
      remaining_km: round(planned, 1),
      current_km: odo.current_km,
      estimated: odo.estimated,
      fuel_left_l: left,
      range_left_km: left === null ? null : Math.round((left * 100) / fuel.rate),
      after_plan_l: left === null ? null : round(Math.max(left - (planned * fuel.rate) / 100, 0), 1),
      refill: left !== null && refillNeeded(left, planned, fuel.rate),
      unlogged_km: recentUnlogged(odo, now),
    },
  };
}

trips.get("/day", async (c) => {
  const date = c.req.query("date") ?? tunisNow().slice(0, 10);
  if (!isDate(date)) return c.json({ error: "invalid" }, 400);
  return c.json(await loadDay(c.env.DB, date));
});

trips.put("/day", async (c) => {
  const b = await body(c.req);
  if (!isDate(b.date) || !isId(b.start_place_id)) return c.json({ error: "invalid" }, 400);
  if (!(await c.env.DB.prepare("SELECT 1 FROM places WHERE id = ?").bind(b.start_place_id).first())) return c.json({ error: "invalid" }, 400);
  await c.env.DB.prepare("INSERT INTO trip_days (date, start_place_id) VALUES (?, ?) ON CONFLICT(date) DO UPDATE SET start_place_id = excluded.start_place_id")
    .bind(b.date, b.start_place_id)
    .run();
  await reroute(c.env, b.date);
  return c.json({ ok: true });
});

trips.post("/places", async (c) => {
  const b = await body(c.req);
  const name = typeof b.name === "string" ? b.name.trim().slice(0, 60) : "";
  if (!name || !num(b.lat, -90, 90) || !num(b.lon, -180, 180)) return c.json({ error: "invalid" }, 400);
  const saved = b.saved === false ? 0 : 1;
  // The first saved place becomes Home.
  const res = await c.env.DB.prepare(
    "INSERT INTO places (name, lat, lon, saved, is_home) VALUES (?, ?, ?, ?, CASE WHEN ? = 1 AND NOT EXISTS (SELECT 1 FROM places WHERE is_home = 1) THEN 1 ELSE 0 END)",
  )
    .bind(name, b.lat, b.lon, saved, saved)
    .run();
  return c.json({ id: res.meta.last_row_id }, 201);
});

trips.put("/places/:id", async (c) => {
  const id = Number(c.req.param("id"));
  const b = await body(c.req);
  if (!Number.isInteger(id) || !(await c.env.DB.prepare("SELECT 1 FROM places WHERE id = ?").bind(id).first())) return c.json({ error: "not_found" }, 404);
  if (b.home === true) {
    await c.env.DB.batch([
      c.env.DB.prepare("UPDATE places SET is_home = 0"),
      c.env.DB.prepare("UPDATE places SET is_home = 1, saved = 1 WHERE id = ?").bind(id),
    ]);
  }
  if (b.saved === true) await c.env.DB.prepare("UPDATE places SET saved = 1 WHERE id = ?").bind(id).run();
  return c.json({ ok: true });
});

// Only hidden: history keeps the name.
trips.delete("/places/:id", async (c) => {
  const res = await c.env.DB.prepare("UPDATE places SET saved = 0, is_home = 0 WHERE id = ?").bind(Number(c.req.param("id"))).run();
  return res.meta.changes ? c.json({ ok: true }) : c.json({ error: "not_found" }, 404);
});

trips.post("/stops", async (c) => {
  const b = await body(c.req);
  if (!isDate(b.date) || !isTime(b.time) || !isId(b.place_id)) return c.json({ error: "invalid" }, 400);
  const db = c.env.DB;
  if (!(await db.prepare("SELECT 1 FROM places WHERE id = ?").bind(b.place_id).first())) return c.json({ error: "invalid" }, 400);
  const start = await startPlaceId(db, b.date);
  if (start === null) return c.json({ error: "no_start" }, 409);
  // Remember the start so that changing Home later does not rewrite this day.
  await db.batch([
    db.prepare("INSERT OR IGNORE INTO trip_days (date, start_place_id) VALUES (?, ?)").bind(b.date, start),
    db.prepare("INSERT INTO trip_stops (depart_at, place_id) VALUES (?, ?)").bind(`${b.date}T${b.time}`, b.place_id),
  ]);
  await reroute(c.env, b.date);
  return c.json({ ok: true }, 201);
});

trips.put("/stops/:id", async (c) => {
  const stop = await stopById(c.env.DB, c.req.param("id"));
  if (!stop) return c.json({ error: "not_found" }, 404);
  const b = await body(c.req);
  const date = stop.depart_at.slice(0, 10);
  if (b.time !== undefined && !isTime(b.time)) return c.json({ error: "invalid" }, 400);
  if (b.km !== undefined && !num(b.km, 0, 2000)) return c.json({ error: "invalid" }, 400);
  if (b.cancelled !== undefined && typeof b.cancelled !== "boolean") return c.json({ error: "invalid" }, 400);
  await c.env.DB.prepare("UPDATE trip_stops SET depart_at = ?, cancelled = ? WHERE id = ?")
    .bind(b.time === undefined ? stop.depart_at : `${date}T${b.time}`, b.cancelled === undefined ? stop.cancelled : b.cancelled ? 1 : 0, stop.id)
    .run();
  await reroute(c.env, date);
  if (b.km !== undefined) {
    // Typed km win, with a duration at town speed when none is known so the stop can still be "done".
    await c.env.DB.prepare("UPDATE trip_stops SET km = ?, duration_s = COALESCE(duration_s, ?), source = 'manual' WHERE id = ?")
      .bind(b.km, Math.round((b.km as number) * 120), stop.id)
      .run();
  }
  return c.json({ ok: true });
});

/** Move up or down: two stops of one day exchange their times. */
trips.post("/swap", async (c) => {
  const b = await body(c.req);
  const a = await stopById(c.env.DB, String(b.a));
  const z = await stopById(c.env.DB, String(b.b));
  if (!a || !z || a.depart_at.slice(0, 10) !== z.depart_at.slice(0, 10)) return c.json({ error: "invalid" }, 400);
  const set = (id: number, at: string) => c.env.DB.prepare("UPDATE trip_stops SET depart_at = ? WHERE id = ?").bind(at, id);
  await c.env.DB.batch([set(a.id, z.depart_at), set(z.id, a.depart_at)]);
  await reroute(c.env, a.depart_at.slice(0, 10));
  return c.json({ ok: true });
});

trips.post("/stops/:id/retry", async (c) => {
  const stop = await stopById(c.env.DB, c.req.param("id"));
  if (!stop) return c.json({ error: "not_found" }, 404);
  await c.env.DB.prepare("UPDATE trip_stops SET routed_at = NULL, source = NULL WHERE id = ?").bind(stop.id).run();
  await reroute(c.env, stop.depart_at.slice(0, 10));
  return c.json({ ok: true });
});

trips.delete("/stops/:id", async (c) => {
  const stop = await stopById(c.env.DB, c.req.param("id"));
  if (!stop) return c.json({ error: "not_found" }, 404);
  await c.env.DB.prepare("DELETE FROM trip_stops WHERE id = ?").bind(stop.id).run();
  await reroute(c.env, stop.depart_at.slice(0, 10));
  return c.json({ ok: true });
});

/** The range shown on the car's display, turned into liters. */
trips.post("/fuel-level", async (c) => {
  const b = await body(c.req);
  if (!num(b.range_km, 0, 2000)) return c.json({ error: "invalid" }, 400);
  const [odo, fuel] = await Promise.all([loadOdometer(c.env.DB), fuelState(c.env.DB)]);
  const liters = round(Math.min(((b.range_km as number) * fuel.rate) / 100, TANK_CAPACITY_L), 1);
  await c.env.DB.prepare("INSERT INTO fuel_levels (recorded_at, odometer_km, liters) VALUES (?, ?, ?)")
    .bind(tunisNow(), odo.current_km, liters)
    .run();
  return c.json({ ok: true }, 201);
});

trips.get("/search", async (c) => {
  const q = (c.req.query("q") ?? "").trim().slice(0, 80);
  if (q.length < 2) return c.json([]);
  const home = await c.env.DB.prepare("SELECT lat, lon FROM places WHERE is_home = 1 LIMIT 1").first<{ lat: number; lon: number }>();
  try {
    return c.json(await mapProvider(c.env).search(q, home ?? null));
  } catch (e) {
    console.error("search failed", e instanceof Error ? e.message : e);
    return c.json({ error: "maps_unavailable" }, 502);
  }
});

trips.get("/tiles/:z/:x/:y", async (c) => {
  const z = Number(c.req.param("z")), x = Number(c.req.param("x")), y = Number(c.req.param("y"));
  if (![z, x, y].every((n) => Number.isInteger(n) && n >= 0) || z > 19 || x >= 2 ** z || y >= 2 ** z) return c.json({ error: "invalid" }, 400);
  try {
    const res = await mapProvider(c.env).tile(z, x, y);
    return new Response(res.body, {
      headers: { "Content-Type": res.headers.get("Content-Type") ?? "image/png", "Cache-Control": "private, max-age=86400" },
    });
  } catch {
    return c.json({ error: "maps_unavailable" }, 502);
  }
});

const slotOf = (time: string) => (time < "11:00" ? "morning" : time < "16:00" ? "midday" : "evening");

/** Where the fuel went over the last 30 days. */
trips.get("/history", async (c) => {
  const db = c.env.DB;
  const now = tunisNow();
  const [rows, odo, fuel] = await Promise.all([
    db.prepare(
      "SELECT s.depart_at, s.km, s.duration_s, s.delay_s, p.name FROM trip_stops s JOIN places p ON p.id = s.place_id WHERE s.cancelled = 0 AND s.km IS NOT NULL AND s.depart_at >= ? ORDER BY s.depart_at",
    ).bind(historyStart(now)).all<{ depart_at: string; km: number; duration_s: number | null; delay_s: number | null; name: string }>(),
    loadOdometer(db, now),
    fuelState(db),
  ]);
  const done = rows.results.filter((r) => isDone({ ...r, cancelled: false }, now));
  const unlogged = recentUnlogged(odo, now);
  const split = splitFuel(done.map((r) => ({ km: r.km, delay_s: r.delay_s ?? 0 })), unlogged, fuel.rate);

  const group = (key: (r: (typeof done)[number]) => string) => {
    const out = new Map<string, { trips: number; km: number; delay_min: number; fuel_l: number }>();
    done.forEach((r, i) => {
      const g = out.get(key(r)) ?? { trips: 0, km: 0, delay_min: 0, fuel_l: 0 };
      g.trips += 1;
      g.km = round(g.km + r.km, 1);
      g.delay_min += Math.round((r.delay_s ?? 0) / 60);
      g.fuel_l = round(g.fuel_l + split.stops[i]!, 2);
      out.set(key(r), g);
    });
    return out;
  };

  const history: TripHistory = {
    days: HISTORY_DAYS,
    km: round(done.reduce((s, r) => s + r.km, 0), 1),
    unlogged_km: unlogged,
    delay_min: done.reduce((s, r) => s + Math.round((r.delay_s ?? 0) / 60), 0),
    fuel_l: split.total_l,
    unlogged_l: split.unlogged_l,
    by_place: [...group((r) => r.name)].map(([name, g]) => ({ name, ...g })).sort((a, b) => b.fuel_l - a.fuel_l),
    by_time: [...group((r) => slotOf(r.depart_at.slice(11, 16)))].map(([slot, g]) => ({
      slot: slot as TripHistory["by_time"][number]["slot"], km: g.km, delay_min: g.delay_min, fuel_l: g.fuel_l,
    })),
  };
  return c.json(history);
});
