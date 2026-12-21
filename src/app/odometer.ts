import { useEffect, useState } from "react";
import i18n from "./i18n";
import type { EntryKind, OdometerEntry } from "../shared/odometer";

export interface OdometerData {
  current_km: number;
  estimated: boolean;
  entries: (OdometerEntry & { conflict: boolean })[];
}

const day = (d: string) => (d.startsWith("0000") ? i18n.t("ui:odo.noDate") : new Date(`${d}T00:00:00Z`).toLocaleDateString(i18n.language, { timeZone: "UTC" }));

/** fetch for anything that saves a km: shows the server's warning and resends if the user keeps the number. */
export async function kmFetch(url: string, init?: RequestInit): Promise<Response> {
  const res = await fetch(url, init);
  if (res.status !== 409) return res;
  const body = (await res.clone().json().catch(() => null)) as { error?: string; conflict?: { kind: EntryKind; date: string; km: number } } | null;
  if (body?.error !== "km_conflict" || !body.conflict) return res;
  const { kind, date, km } = body.conflict;
  const message = i18n.t("ui:odo.confirm", { kind: i18n.t(`ui:odo.kind.${kind}`), date: day(date), km: km.toLocaleString(i18n.language) });
  return window.confirm(message) ? fetch(`${url}${url.includes("?") ? "&" : "?"}force=1`, init) : res;
}

export async function loadOdometerData(): Promise<OdometerData> {
  const res = await fetch("/api/odometer");
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as OdometerData;
}

/** The one current km every form shows; null until loaded. */
export function useCurrentKm() {
  const [km, setKm] = useState<{ current_km: number; estimated: boolean } | null>(null);
  useEffect(() => { loadOdometerData().then(setKm, () => {}); }, []);
  return km;
}
