import { Hono } from "hono";
import { kmConflict } from "./odometer";
import { computeLiters, computeStats, priceAt, round, type PricePoint } from "../shared/fuel";
import { estimateTank } from "../shared/tank";
import type { FuelFill, FuelFillInput, User } from "../shared/types";

interface Row extends Omit<FuelFill, "liters_exact" | "full_tank"> {
  liters_exact: number;
  full_tank: number;
}

const COLUMNS = "id, filled_at, odometer_km, amount_dt, liters, liters_exact, price_per_liter, full_tank, station, added_by, paid_by";

const toFill = (r: Row): FuelFill => ({ ...r, liters_exact: !!r.liters_exact, full_tank: !!r.full_tank });

export function parseFuelInput(b: unknown): FuelFillInput | null {
  if (!b || typeof b !== "object") return null;
  const o = b as Record<string, unknown>;
  if (typeof o.filled_at !== "string" || !/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?/.test(o.filled_at) || Number.isNaN(Date.parse(o.filled_at))) return null;
  const km = o.odometer_km;
  if (typeof km !== "number" || !Number.isInteger(km) || km < 0 || km > 2_000_000) return null;
  const amount = o.amount_dt;
  if (typeof amount !== "number" || !(amount > 0) || amount > 5000) return null;
  const liters = o.liters ?? null;
  if (liters !== null && (typeof liters !== "number" || !(liters > 0) || liters > 300)) return null;
  const paidBy = o.paid_by ?? null;
  if (paidBy !== null && (typeof paidBy !== "number" || !Number.isInteger(paidBy))) return null;
  const station = typeof o.station === "string" && o.station.trim() ? o.station.trim() : null;
  if (station && station.length > 60) return null;
  if (typeof o.full_tank !== "boolean") return null;
  const range = o.range_km ?? null;
  if (range !== null && (typeof range !== "number" || !(range >= 0) || range > 2000)) return null;
  return { filled_at: o.filled_at, odometer_km: km, amount_dt: amount, full_tank: o.full_tank, station, liters, paid_by: paidBy, ...(range === null ? {} : { range_km: range }) };
}

export const fuelRoutes = new Hono<{ Bindings: { DB: D1Database }; Variables: { user: User } }>();

fuelRoutes.get("/", async (c) => {
  const [fills, prices, users] = await Promise.all([
    c.env.DB.prepare(`SELECT ${COLUMNS} FROM fuel_fills ORDER BY odometer_km DESC, filled_at DESC`).all<Row>(),
    c.env.DB.prepare("SELECT price_per_liter, valid_from FROM fuel_prices WHERE fuel_type = 'sans_plomb' ORDER BY valid_from DESC").all<PricePoint>(),
    c.env.DB.prepare("SELECT id, name FROM users ORDER BY id").all<{ id: number; name: string }>(),
  ]);
  const list = fills.results.map(toFill);
  const today = new Date().toISOString().slice(0, 10);
  return c.json({
    fills: list,
    stats: computeStats(list),
    current_price: priceAt(prices.results, today),
    users: users.results,
  });
});

fuelRoutes.post("/", async (c) => {
  const input = parseFuelInput(await c.req.json().catch(() => null));
  if (!input) return c.json({ error: "invalid" }, 400);
  const user = c.get("user");

  const paidBy = input.paid_by ?? user.id;
  const payer = await c.env.DB.prepare("SELECT id FROM users WHERE id = ?").bind(paidBy).first();
  if (!payer) return c.json({ error: "invalid" }, 400);

  const prices = (await c.env.DB.prepare("SELECT price_per_liter, valid_from FROM fuel_prices WHERE fuel_type = 'sans_plomb'").all<PricePoint>()).results;
  const price = priceAt(prices, input.filled_at);
  if (price === null) return c.json({ error: "no_price" }, 409);

  const conflict = await kmConflict(c.env.DB, c.req.query("force"), {
    date: input.filled_at.slice(0, 10), at: input.filled_at.length > 10 ? input.filled_at.slice(0, 16) : null, km: input.odometer_km,
  });
  if (conflict) return c.json(conflict, 409);

  const liters = computeLiters(input.amount_dt, price, input.liters);
  // With exact liters, store the price actually paid per liter.
  const pricePerLiter = input.liters === null ? price : round(input.amount_dt / input.liters, 3);
  const res = await c.env.DB.prepare(
    "INSERT INTO fuel_fills (filled_at, odometer_km, amount_dt, liters, liters_exact, price_per_liter, full_tank, station, added_by, paid_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
  )
    .bind(input.filled_at, input.odometer_km, input.amount_dt, liters, input.liters === null ? 0 : 1, pricePerLiter, input.full_tank ? 1 : 0, input.station, user.id, paidBy)
    .run();
  if (input.range_km !== undefined) {
    // The range shown before filling says what was in the tank: kept for the Trips fuel estimate.
    const fills = (await c.env.DB.prepare(`SELECT ${COLUMNS} FROM fuel_fills`).all<Row>()).results.map(toFill);
    const tank = estimateTank(input.range_km, liters, computeStats(fills).avg_l_per_100km);
    await c.env.DB.prepare("INSERT INTO fuel_levels (recorded_at, odometer_km, liters, fill_id) VALUES (?, ?, ?, ?)")
      .bind(input.filled_at.length === 10 ? `${input.filled_at}T23:59` : input.filled_at.slice(0, 16), input.odometer_km, tank.before_l, res.meta.last_row_id)
      .run();
  }
  return c.json({ id: res.meta.last_row_id }, 201);
});

fuelRoutes.delete("/:id", async (c) => {
  const id = Number(c.req.param("id"));
  if (!Number.isInteger(id)) return c.json({ error: "invalid" }, 400);
  await c.env.DB.prepare("DELETE FROM fuel_levels WHERE fill_id = ?").bind(id).run();
  const res = await c.env.DB.prepare("DELETE FROM fuel_fills WHERE id = ?").bind(id).run();
  return res.meta.changes ? c.json({ ok: true }) : c.json({ error: "not_found" }, 404);
});
