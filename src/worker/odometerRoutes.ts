import { Hono } from "hono";
import { findConflict, type EntryKind } from "../shared/odometer";
import type { User } from "../shared/types";
import { kmConflict, loadEntries, loadOdometer } from "./odometer";

/** Mounted under /api/odometer: the current km and every number it comes from. */
export const odometerRoutes = new Hono<{ Bindings: { DB: D1Database }; Variables: { user: User } }>();

odometerRoutes.get("/", async (c) => {
  const [odo, entries] = await Promise.all([loadOdometer(c.env.DB), loadEntries(c.env.DB)]);
  const list = entries
    .map((e) => {
      const others = entries.filter((o) => o !== e);
      return { ...e, conflict: !!findConflict(others, { date: e.date, at: e.timed ? e.at : null, km: e.km }) };
    })
    .sort((a, b) => b.date.localeCompare(a.date) || b.km - a.km);
  return c.json({ current_km: odo.current_km, estimated: odo.estimated, entries: list });
});

const TABLES: Record<EntryKind, { table: string; column: string }> = {
  reading: { table: "km_readings", column: "km" },
  fill: { table: "fuel_fills", column: "odometer_km" },
  service: { table: "services", column: "km" },
  purchase: { table: "cars", column: "start_km" },
};

/** Corrects the number of one entry, wherever it was typed. */
odometerRoutes.put("/:kind/:id", async (c) => {
  const kind = c.req.param("kind") as EntryKind;
  const id = Number(c.req.param("id"));
  const km = ((await c.req.json().catch(() => null)) as { km?: unknown } | null)?.km;
  if (!Object.hasOwn(TABLES, kind) || typeof km !== "number" || !Number.isInteger(km) || km < 0 || km > 2_000_000)
    return c.json({ error: "invalid" }, 400);
  const entry = (await loadEntries(c.env.DB)).find((e) => e.kind === kind && e.id === id);
  if (!entry) return c.json({ error: "not_found" }, 404);
  const conflict = await kmConflict(c.env.DB, c.req.query("force"), { date: entry.date, at: entry.timed ? entry.at : null, km }, entry);
  if (conflict) return c.json(conflict, 409);
  const { table, column } = TABLES[kind];
  await c.env.DB.prepare(`UPDATE ${table} SET ${column} = ? WHERE id = ?`).bind(km, id).run();
  if (kind === "fill") await c.env.DB.prepare("UPDATE fuel_levels SET odometer_km = ? WHERE fill_id = ?").bind(km, id).run();
  return c.json({ ok: true });
});

// Only odometer updates: fill-ups and services hold costs and are deleted from their own tabs.
odometerRoutes.delete("/reading/:id", async (c) => {
  const res = await c.env.DB.prepare("DELETE FROM km_readings WHERE id = ?").bind(Number(c.req.param("id"))).run();
  return res.meta.changes ? c.json({ ok: true }) : c.json({ error: "not_found" }, 404);
});
