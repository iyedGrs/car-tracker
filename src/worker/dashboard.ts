import { Hono } from "hono";
import { toCsv } from "../shared/csv";
import { costPerKm, monthlySplit, type CostEntry, type DashboardData, type DueItem } from "../shared/dashboard";
import { computeStats, round } from "../shared/fuel";
import type { FuelFill, User } from "../shared/types";
import { buildReminders } from "./maintenance";

export const dashboard = new Hono<{ Bindings: { DB: D1Database }; Variables: { user: User } }>();

interface FuelRow { filled_at: string; odometer_km: number; amount_dt: number; liters: number; liters_exact: number; price_per_liter: number; full_tank: number; station: string | null; added_by: number; paid_by: number; id: number }
interface ServiceRow { id: number; date: string; km: number; garage: string | null; cost: number | null; notes: string | null; added_by: number; paid_by: number | null; items: string | null }

const FUEL_SQL = "SELECT id, filled_at, odometer_km, amount_dt, liters, liters_exact, price_per_liter, full_tank, station, added_by, paid_by FROM fuel_fills ORDER BY filled_at";
// Service cost is the total when given, otherwise the sum of its item costs.
const SERVICE_SQL = `SELECT s.id, s.date, s.km, s.garage, s.notes, s.added_by, s.paid_by,
  COALESCE(s.total_cost, (SELECT SUM(cost) FROM service_items WHERE service_id = s.id)) AS cost,
  (SELECT group_concat(COALESCE(it.name, it.key), ' | ') FROM service_items si JOIN item_types it ON it.id = si.item_type_id WHERE si.service_id = s.id) AS items
  FROM services s ORDER BY s.date, s.km`;

dashboard.get("/", async (c) => {
  const db = c.env.DB;
  const [car, reminders, fuel, services, users, types] = await Promise.all([
    db.prepare("SELECT start_km FROM cars ORDER BY id LIMIT 1").first<{ start_km: number }>(),
    buildReminders(db),
    db.prepare(FUEL_SQL).all<FuelRow>(),
    db.prepare(SERVICE_SQL).all<ServiceRow>(),
    db.prepare("SELECT id, name FROM users ORDER BY id").all<{ id: number; name: string }>(),
    db.prepare("SELECT id, key, name FROM item_types").all<{ id: number; key: string | null; name: string | null }>(),
  ]);
  if (!car || !reminders) return c.json({ error: "not_found" }, 404);

  const fills: FuelFill[] = fuel.results.map((r) => ({ ...r, liters_exact: !!r.liters_exact, full_tank: !!r.full_tank }));
  const stats = computeStats(fills);
  const month = reminders.today.slice(0, 7);

  const entries: CostEntry[] = [
    ...fuel.results.map((r) => ({ date: r.filled_at, amount: r.amount_dt, paid_by: r.paid_by })),
    ...services.results.filter((s) => s.cost).map((s) => ({ date: s.date, amount: s.cost as number, paid_by: s.paid_by ?? s.added_by })),
  ];
  const fuelCost = fuel.results.reduce((s, r) => s + r.amount_dt, 0);
  const serviceCost = services.results.reduce((s, r) => s + (r.cost ?? 0), 0);

  const rank = { overdue: 0, due_soon: 1 } as const;
  const due: DueItem[] = [];
  for (const r of reminders.reminders) {
    if (r.status !== "overdue" && r.status !== "due_soon") continue;
    const t = types.results.find((x) => x.id === r.item_type_id);
    due.push({ kind: "service", key: t?.key ?? null, name: t?.name ?? null, status: r.status, days_left: r.days_left, km_left: r.km_left, due_date: r.due_date ?? r.estimated_date });
  }
  for (const d of reminders.deadlines) {
    if (d.status === "ok") continue;
    due.push({ kind: "paperwork", key: d.type, name: d.label, status: d.status, days_left: d.days_left, km_left: null, due_date: d.due_date });
  }
  due.sort((a, b) => rank[a.status] - rank[b.status] || (a.days_left ?? 1e9) - (b.days_left ?? 1e9));

  const body: DashboardData = {
    current_km: reminders.current_km,
    current_km_estimated: reminders.current_km_estimated,
    real_km: reminders.real_km,
    due_soon: due,
    last_l_per_100km: stats.last_l_per_100km,
    avg_l_per_100km: stats.avg_l_per_100km,
    fuel_this_month: stats.monthly.find((m) => m.month === month)?.amount_dt ?? 0,
    month,
    total_cost: round(fuelCost + serviceCost, 3),
    fuel_cost: round(fuelCost, 3),
    service_cost: round(serviceCost, 3),
    cost_per_km: costPerKm(fuelCost + serviceCost, car.start_km, reminders.current_km),
    users: users.results,
    split: monthlySplit(entries),
  };
  return c.json(body);
});

/** Every fill-up and service in one file, oldest first. */
export const exportRoutes = new Hono<{ Bindings: { DB: D1Database }; Variables: { user: User } }>();

exportRoutes.get("/", async (c) => {
  const db = c.env.DB;
  const [fuel, services, users] = await Promise.all([
    db.prepare(FUEL_SQL).all<FuelRow>(),
    db.prepare(SERVICE_SQL).all<ServiceRow>(),
    db.prepare("SELECT id, name FROM users").all<{ id: number; name: string }>(),
  ]);
  const name = (id: number | null) => users.results.find((u) => u.id === id)?.name ?? "";

  type Line = (string | number | boolean | null)[];
  const lines: { sort: string; row: Line }[] = [
    ...fuel.results.map((r) => ({
      sort: r.filled_at,
      row: ["fuel", r.filled_at.slice(0, 10), r.odometer_km, r.amount_dt, r.liters, r.price_per_liter, !!r.full_tank, r.station, "", "", name(r.paid_by), name(r.added_by)] as Line,
    })),
    ...services.results.map((r) => ({
      sort: r.date,
      row: ["service", r.date, r.km, r.cost, "", "", "", r.garage, r.items, r.notes, name(r.paid_by ?? r.added_by), name(r.added_by)] as Line,
    })),
  ].sort((a, b) => a.sort.localeCompare(b.sort));

  const header = ["type", "date", "km", "amount_dt", "liters", "price_per_liter_dt", "full_tank", "station_or_garage", "service_items", "notes", "paid_by", "added_by"];
  const csv = toCsv([header, ...lines.map((l) => l.row)]);
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="car-tracker-${new Date().toISOString().slice(0, 10)}.csv"`,
      "Cache-Control": "no-store",
    },
  });
});
