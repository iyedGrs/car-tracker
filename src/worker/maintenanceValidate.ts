import { DEADLINE_TYPES, type DeadlineInput, type DeadlineType, type ItemTypeInput, type ServiceInput } from "../shared/maintenance";

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const isDate = (v: unknown): v is string => typeof v === "string" && DATE.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`));
const text = (v: unknown, max: number): string | null | undefined => {
  if (v === undefined || v === null || v === "") return null;
  return typeof v === "string" && v.trim().length <= max ? v.trim() || null : undefined; // undefined = invalid
};
const posInt = (v: unknown, max: number): number | null | undefined => {
  if (v === undefined || v === null || v === "") return null;
  return typeof v === "number" && Number.isInteger(v) && v > 0 && v <= max ? v : undefined;
};
const money = (v: unknown): number | null | undefined => {
  if (v === undefined || v === null || v === "") return null;
  return typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= 1_000_000 ? Math.round(v * 1000) / 1000 : undefined;
};
const rec = (b: unknown) => (b && typeof b === "object" ? (b as Record<string, unknown>) : null);

export function parseService(b: unknown): ServiceInput | null {
  const o = rec(b);
  if (!o || !isDate(o.date)) return null;
  const km = o.km;
  if (typeof km !== "number" || !Number.isInteger(km) || km < 0 || km > 2_000_000) return null;
  const garage = text(o.garage, 100);
  const notes = text(o.notes, 1000);
  const total = money(o.total_cost);
  const paidBy = o.paid_by === undefined || o.paid_by === null ? null : o.paid_by;
  if (garage === undefined || notes === undefined || total === undefined) return null;
  if (paidBy !== null && (typeof paidBy !== "number" || !Number.isInteger(paidBy))) return null;
  if (!Array.isArray(o.items) || o.items.length > 40) return null;
  const items: ServiceInput["items"] = [];
  for (const raw of o.items) {
    const it = rec(raw);
    if (!it || typeof it.item_type_id !== "number" || !Number.isInteger(it.item_type_id)) return null;
    const detail = text(it.detail, 200);
    const cost = money(it.cost);
    if (detail === undefined || cost === undefined) return null;
    items.push({ item_type_id: it.item_type_id, detail, cost });
  }
  if (new Set(items.map((i) => i.item_type_id)).size !== items.length) return null;
  return { date: o.date, km, garage, total_cost: total, notes, paid_by: paidBy, items };
}

export function parseItemType(b: unknown, custom: boolean): ItemTypeInput | null {
  const o = rec(b);
  if (!o) return null;
  const km = posInt(o.interval_km, 1_000_000);
  const months = posInt(o.interval_months, 600);
  const name = text(o.name, 80);
  const planned = o.planned_date === undefined || o.planned_date === null || o.planned_date === "" ? null : o.planned_date;
  if (km === undefined || months === undefined || name === undefined) return null;
  if (planned !== null && !isDate(planned)) return null;
  if (custom && !name) return null;
  const status = o.status_at_start === "planned" ? "planned" : o.status_at_start === "check_soon" || o.status_at_start === undefined ? "check_soon" : null;
  if (!status) return null;
  return { name, interval_km: km, interval_months: months, status_at_start: status, planned_date: planned, active: o.active !== false };
}

export function parseDeadline(b: unknown): DeadlineInput | null {
  const o = rec(b);
  if (!o || !isDate(o.due_date) || !DEADLINE_TYPES.includes(o.type as DeadlineType)) return null;
  const label = text(o.label, 80);
  if (label === undefined) return null;
  return { type: o.type as DeadlineType, label, due_date: o.due_date };
}

export function parseReading(b: unknown): { date: string; km: number } | null {
  const o = rec(b);
  if (!o || !isDate(o.date) || typeof o.km !== "number" || !Number.isInteger(o.km) || o.km < 0 || o.km > 2_000_000) return null;
  return { date: o.date, km: o.km };
}
