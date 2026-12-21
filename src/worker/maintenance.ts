import { Hono } from "hono";
import { parseDeadline, parseItemType, parseReading, parseService } from "./maintenanceValidate";
import { kmConflict, loadOdometer } from "./odometer";
import { tunisNow } from "../shared/trips";
import { computeReminder, deadlineStatus, kmPerWeek, type Reading } from "./reminders";
import type { Deadline, ItemType, Person, RemindersResponse, Service } from "../shared/maintenance";
import type { User } from "../shared/types";

interface Env {
  DB: D1Database;
  RECEIPTS: KVNamespace;
}

const RECEIPT_TYPES = ["image/jpeg", "image/png", "image/webp", "image/heic"];
const RECEIPT_MAX_BYTES = 5 * 1024 * 1024;
const receiptKey = (id: number) => `receipts/service-${id}`;

/** Mounted under /api/maintenance, after the sign-in middleware of the main app. */
export const maintenance = new Hono<{ Bindings: Env; Variables: { user: User } }>();

const carId = async (db: D1Database) => (await db.prepare("SELECT id FROM cars ORDER BY id LIMIT 1").first<{ id: number }>())?.id ?? null;
const today = () => new Date().toISOString().slice(0, 10);
const idParam = (v: string) => (/^\d+$/.test(v) ? Number(v) : null);

maintenance.get("/people", async (c) => {
  const { results } = await c.env.DB.prepare("SELECT id, name FROM users ORDER BY id").all<Person>();
  return c.json(results);
});

// ---- Item types (editable intervals) ----
maintenance.get("/item-types", async (c) => {
  const { results } = await c.env.DB.prepare(
    "SELECT id, key, name, interval_km, interval_months, status_at_start, planned_date, active FROM item_types ORDER BY id",
  ).all<ItemType>();
  return c.json(results);
});

maintenance.post("/item-types", async (c) => {
  const input = parseItemType(await c.req.json().catch(() => null), true);
  if (!input) return c.json({ error: "invalid" }, 400);
  const res = await c.env.DB.prepare(
    "INSERT INTO item_types (name, interval_km, interval_months, status_at_start, planned_date, active) VALUES (?, ?, ?, ?, ?, ?)",
  )
    .bind(input.name, input.interval_km, input.interval_months, input.status_at_start, input.planned_date, input.active ? 1 : 0)
    .run();
  return c.json({ id: res.meta.last_row_id }, 201);
});

maintenance.put("/item-types/:id", async (c) => {
  const id = idParam(c.req.param("id"));
  const row = id === null ? null : await c.env.DB.prepare("SELECT key FROM item_types WHERE id = ?").bind(id).first<{ key: string | null }>();
  if (!row) return c.json({ error: "not_found" }, 404);
  const input = parseItemType(await c.req.json().catch(() => null), row.key === null);
  if (!input) return c.json({ error: "invalid" }, 400);
  await c.env.DB.prepare(
    "UPDATE item_types SET name = COALESCE(?, name), interval_km = ?, interval_months = ?, status_at_start = ?, planned_date = ?, active = ? WHERE id = ?",
  )
    .bind(row.key === null ? input.name : null, input.interval_km, input.interval_months, input.status_at_start, input.planned_date, input.active ? 1 : 0, id)
    .run();
  return c.json({ ok: true });
});

// ---- Services ----
interface ServiceRow {
  id: number;
  date: string;
  km: number;
  garage: string | null;
  total_cost: number | null;
  notes: string | null;
  receipt_type: string | null;
  added_by: number;
  paid_by: number | null;
  added_by_name: string;
  paid_by_name: string | null;
}

async function loadServices(db: D1Database, onlyId?: number): Promise<Service[]> {
  const where = onlyId === undefined ? "" : "WHERE s.id = ?";
  const stmt = db.prepare(
    `SELECT s.id, s.date, s.km, s.garage, s.total_cost, s.notes, s.receipt_type, s.added_by, s.paid_by,
            a.name AS added_by_name, p.name AS paid_by_name
     FROM services s JOIN users a ON a.id = s.added_by LEFT JOIN users p ON p.id = s.paid_by
     ${where} ORDER BY s.date DESC, s.km DESC, s.id DESC`,
  );
  const { results } = await (onlyId === undefined ? stmt : stmt.bind(onlyId)).all<ServiceRow>();
  const { results: items } = await db
    .prepare("SELECT id, service_id, item_type_id, detail, cost FROM service_items ORDER BY id")
    .all<{ id: number; service_id: number; item_type_id: number; detail: string | null; cost: number | null }>();
  return results.map((s) => ({
    ...s,
    items: items.filter((i) => i.service_id === s.id).map(({ service_id: _s, ...rest }) => rest),
  }));
}

maintenance.get("/services", async (c) => c.json(await loadServices(c.env.DB)));

async function itemsExist(db: D1Database, ids: number[]) {
  if (!ids.length) return true;
  const { results } = await db.prepare(`SELECT id FROM item_types WHERE id IN (${ids.map(() => "?").join(",")})`).bind(...ids).all();
  return results.length === ids.length;
}

async function userExists(db: D1Database, id: number | null) {
  return id === null || !!(await db.prepare("SELECT 1 FROM users WHERE id = ?").bind(id).first());
}

maintenance.post("/services", async (c) => {
  const input = parseService(await c.req.json().catch(() => null));
  const car = await carId(c.env.DB);
  if (!input || car === null) return c.json({ error: "invalid" }, 400);
  if (!(await itemsExist(c.env.DB, input.items.map((i) => i.item_type_id))) || !(await userExists(c.env.DB, input.paid_by)))
    return c.json({ error: "invalid" }, 400);
  const conflict = await kmConflict(c.env.DB, c.req.query("force"), { date: input.date, km: input.km });
  if (conflict) return c.json(conflict, 409);
  const user = c.get("user");
  const res = await c.env.DB.prepare(
    "INSERT INTO services (car_id, date, km, garage, total_cost, notes, added_by, paid_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
  )
    .bind(car, input.date, input.km, input.garage, input.total_cost, input.notes, user.id, input.paid_by)
    .run();
  const id = res.meta.last_row_id;
  if (input.items.length) {
    await c.env.DB.batch(
      input.items.map((i) =>
        c.env.DB.prepare("INSERT INTO service_items (service_id, item_type_id, detail, cost) VALUES (?, ?, ?, ?)").bind(id, i.item_type_id, i.detail, i.cost),
      ),
    );
  }
  return c.json({ id }, 201);
});

maintenance.put("/services/:id", async (c) => {
  const id = idParam(c.req.param("id"));
  const input = parseService(await c.req.json().catch(() => null));
  if (id === null || !input) return c.json({ error: "invalid" }, 400);
  const before = await c.env.DB.prepare("SELECT date, km FROM services WHERE id = ?").bind(id).first<{ date: string; km: number }>();
  if (!before) return c.json({ error: "not_found" }, 404);
  if (before.km !== input.km || before.date !== input.date) {
    const conflict = await kmConflict(c.env.DB, c.req.query("force"), { date: input.date, km: input.km }, { kind: "service", id });
    if (conflict) return c.json(conflict, 409);
  }
  if (!(await itemsExist(c.env.DB, input.items.map((i) => i.item_type_id))) || !(await userExists(c.env.DB, input.paid_by)))
    return c.json({ error: "invalid" }, 400);
  await c.env.DB.batch([
    c.env.DB.prepare("UPDATE services SET date = ?, km = ?, garage = ?, total_cost = ?, notes = ?, paid_by = ? WHERE id = ?").bind(
      input.date, input.km, input.garage, input.total_cost, input.notes, input.paid_by, id,
    ),
    c.env.DB.prepare("DELETE FROM service_items WHERE service_id = ?").bind(id),
    ...input.items.map((i) =>
      c.env.DB.prepare("INSERT INTO service_items (service_id, item_type_id, detail, cost) VALUES (?, ?, ?, ?)").bind(id, i.item_type_id, i.detail, i.cost),
    ),
  ]);
  return c.json({ ok: true });
});

maintenance.delete("/services/:id", async (c) => {
  const id = idParam(c.req.param("id"));
  if (id === null) return c.json({ error: "invalid" }, 400);
  await c.env.RECEIPTS.delete(receiptKey(id));
  await c.env.DB.batch([
    c.env.DB.prepare("DELETE FROM service_items WHERE service_id = ?").bind(id),
    c.env.DB.prepare("DELETE FROM services WHERE id = ?").bind(id),
  ]);
  return c.json({ ok: true });
});

// ---- Receipt photo (Workers KV) ----
maintenance.put("/services/:id/receipt", async (c) => {
  const id = idParam(c.req.param("id"));
  if (id === null || !(await c.env.DB.prepare("SELECT 1 FROM services WHERE id = ?").bind(id).first())) return c.json({ error: "not_found" }, 404);
  const type = (c.req.header("Content-Type") ?? "").split(";")[0]?.trim().toLowerCase() ?? "";
  if (!RECEIPT_TYPES.includes(type)) return c.json({ error: "invalid_type" }, 415);
  const declared = Number(c.req.header("Content-Length") ?? "0");
  if (declared > RECEIPT_MAX_BYTES) return c.json({ error: "too_large" }, 413);
  const body = await c.req.arrayBuffer();
  if (body.byteLength === 0) return c.json({ error: "invalid" }, 400);
  if (body.byteLength > RECEIPT_MAX_BYTES) return c.json({ error: "too_large" }, 413);
  await c.env.RECEIPTS.put(receiptKey(id), body);
  await c.env.DB.prepare("UPDATE services SET receipt_type = ? WHERE id = ?").bind(type, id).run();
  return c.json({ ok: true });
});

maintenance.get("/services/:id/receipt", async (c) => {
  const id = idParam(c.req.param("id"));
  const row = id === null ? null : await c.env.DB.prepare("SELECT receipt_type FROM services WHERE id = ?").bind(id).first<{ receipt_type: string | null }>();
  const obj = row?.receipt_type && id !== null ? await c.env.RECEIPTS.get(receiptKey(id), "arrayBuffer") : null;
  if (!obj) return c.json({ error: "not_found" }, 404);
  return new Response(obj, { headers: { "Content-Type": row?.receipt_type ?? "application/octet-stream", "Cache-Control": "private, max-age=3600", "X-Content-Type-Options": "nosniff" } });
});

maintenance.delete("/services/:id/receipt", async (c) => {
  const id = idParam(c.req.param("id"));
  if (id === null) return c.json({ error: "invalid" }, 400);
  await c.env.RECEIPTS.delete(receiptKey(id));
  await c.env.DB.prepare("UPDATE services SET receipt_type = NULL WHERE id = ?").bind(id).run();
  return c.json({ ok: true });
});

// ---- Odometer readings ----
maintenance.post("/odometer", async (c) => {
  const input = parseReading(await c.req.json().catch(() => null));
  const car = await carId(c.env.DB);
  if (!input || car === null) return c.json({ error: "invalid" }, 400);
  const at = input.date === tunisNow().slice(0, 10) ? tunisNow() : null;
  const conflict = await kmConflict(c.env.DB, c.req.query("force"), { date: input.date, at, km: input.km });
  if (conflict) return c.json(conflict, 409);
  await c.env.DB.prepare("INSERT INTO km_readings (car_id, date, km, added_by, recorded_at) VALUES (?, ?, ?, ?, ?)")
    .bind(car, input.date, input.km, c.get("user").id, at ?? `${input.date}T23:59`)
    .run();
  return c.json({ ok: true }, 201);
});

// ---- Paperwork deadlines ----
const deadlineRows = async (db: D1Database, now: string): Promise<Deadline[]> => {
  const { results } = await db.prepare("SELECT id, type, label, due_date FROM deadlines ORDER BY due_date").all<Omit<Deadline, "status" | "days_left">>();
  return results.map((d) => ({ ...d, ...deadlineStatus(d.due_date, now) }));
};

maintenance.get("/deadlines", async (c) => c.json(await deadlineRows(c.env.DB, today())));

maintenance.post("/deadlines", async (c) => {
  const input = parseDeadline(await c.req.json().catch(() => null));
  const car = await carId(c.env.DB);
  if (!input || car === null) return c.json({ error: "invalid" }, 400);
  const res = await c.env.DB.prepare("INSERT INTO deadlines (car_id, type, label, due_date, updated_by) VALUES (?, ?, ?, ?, ?)")
    .bind(car, input.type, input.label, input.due_date, c.get("user").id)
    .run();
  return c.json({ id: res.meta.last_row_id }, 201);
});

maintenance.put("/deadlines/:id", async (c) => {
  const id = idParam(c.req.param("id"));
  const input = parseDeadline(await c.req.json().catch(() => null));
  if (id === null || !input) return c.json({ error: "invalid" }, 400);
  const res = await c.env.DB.prepare("UPDATE deadlines SET type = ?, label = ?, due_date = ?, updated_by = ? WHERE id = ?")
    .bind(input.type, input.label, input.due_date, c.get("user").id, id)
    .run();
  return res.meta.changes ? c.json({ ok: true }) : c.json({ error: "not_found" }, 404);
});

maintenance.delete("/deadlines/:id", async (c) => {
  const id = idParam(c.req.param("id"));
  if (id === null) return c.json({ error: "invalid" }, 400);
  await c.env.DB.prepare("DELETE FROM deadlines WHERE id = ?").bind(id).run();
  return c.json({ ok: true });
});

// ---- Reminders ----
/** Fill-ups come from the fuel log (another build step); ignored while that table does not exist. */
async function fuelReadings(db: D1Database): Promise<Reading[]> {
  try {
    const { results } = await db.prepare("SELECT substr(filled_at, 1, 10) AS date, odometer_km AS km FROM fuel_fills").all<Reading>();
    return results;
  } catch {
    return [];
  }
}

/** Reminders and deadlines as shown on the maintenance tab and the dashboard; null when there is no car. */
export async function buildReminders(db: D1Database): Promise<RemindersResponse | null> {
  const now = today();
  const car = await db.prepare("SELECT start_km, purchase_date FROM cars ORDER BY id LIMIT 1").first<{ start_km: number; purchase_date: string | null }>();
  if (!car) return null;

  const [manual, serviceRows, fuel, types, lastRows] = await Promise.all([
    db.prepare("SELECT date, km FROM km_readings").all<Reading>(),
    db.prepare("SELECT date, km FROM services").all<Reading>(),
    fuelReadings(db),
    db.prepare("SELECT id, interval_km, interval_months, status_at_start FROM item_types WHERE active = 1 ORDER BY id").all<{
      id: number; interval_km: number | null; interval_months: number | null; status_at_start: "planned" | "check_soon";
    }>(),
    db.prepare("SELECT si.item_type_id, s.date, s.km FROM service_items si JOIN services s ON s.id = si.service_id ORDER BY s.date DESC, s.km DESC").all<Reading & { item_type_id: number }>(),
  ]);

  const readings: Reading[] = [...manual.results, ...serviceRows.results, ...fuel];
  if (car.purchase_date) readings.push({ date: car.purchase_date, km: car.start_km });
  const odometer = await loadOdometer(db);
  const currentKm = odometer.current_km;
  const perWeek = kmPerWeek(readings);

  const last = new Map<number, Reading>();
  for (const r of lastRows.results) if (!last.has(r.item_type_id)) last.set(r.item_type_id, { date: r.date, km: r.km });

  const body: RemindersResponse = {
    today: now,
    current_km: currentKm,
    current_km_estimated: odometer.estimated,
    real_km: odometer.real_km,
    km_per_week: perWeek === null ? null : Math.round(perWeek),
    reminders: types.results.map((t) =>
      computeReminder({ item_type_id: t.id, interval_km: t.interval_km, interval_months: t.interval_months, status_at_start: t.status_at_start, last: last.get(t.id) ?? null }, now, currentKm, perWeek),
    ),
    deadlines: await deadlineRows(db, now),
  };
  return body;
}

maintenance.get("/reminders", async (c) => {
  const body = await buildReminders(c.env.DB);
  return body ? c.json(body) : c.json({ error: "not_found" }, 404);
});
