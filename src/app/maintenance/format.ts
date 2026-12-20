import type { ItemType } from "../../shared/maintenance";

export const fmtDate = (d: string, lang: string) =>
  new Date(`${d}T00:00:00Z`).toLocaleDateString(lang, { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" });
export const fmtKm = (km: number, lang: string) => `${km.toLocaleString(lang)} km`;
export const fmtDt = (v: number, lang: string) =>
  `${v.toLocaleString(lang, { minimumFractionDigits: 3, maximumFractionDigits: 3 })} DT`;
export const itemName = (it: Pick<ItemType, "key" | "name">, t: (k: string) => string) =>
  it.key ? t(`items.${it.key}`) : (it.name ?? "?");
export const todayIso = () => new Date().toISOString().slice(0, 10);
