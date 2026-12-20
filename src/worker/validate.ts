import type { CarInput, Language } from "../shared/types";

const str = (v: unknown, max: number): string | null =>
  typeof v === "string" && v.trim() && v.trim().length <= max ? v.trim() : null;

export function parseCarInput(b: unknown): CarInput | null {
  if (!b || typeof b !== "object") return null;
  const o = b as Record<string, unknown>;
  const model = str(o.model, 80);
  const startKm = o.start_km;
  if (!model || typeof startKm !== "number" || !Number.isInteger(startKm) || startKm < 0 || startKm > 2_000_000) return null;
  const year = o.year ?? null;
  if (year !== null && (typeof year !== "number" || !Number.isInteger(year) || year < 1980 || year > 2100)) return null;
  const date = o.purchase_date ?? null;
  if (date !== null && (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date))) return null;
  const plate = o.plate === null || o.plate === "" || o.plate === undefined ? null : str(o.plate, 20);
  if (o.plate && !plate) return null;
  return { model, year, plate, purchase_date: date, start_km: startKm };
}

export const parseLanguage = (v: unknown): Language | null => (v === "fr" || v === "en" ? v : null);
