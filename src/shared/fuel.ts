import type { FuelFill, FuelStats } from "./types";

export const BASELINE_L_PER_100KM = 7.3;

export interface PricePoint {
  price_per_liter: number;
  valid_from: string;
}

/** Price valid at `date`: latest valid_from not after it; falls back to the oldest known price. */
export function priceAt(prices: PricePoint[], date: string): number | null {
  if (!prices.length) return null;
  const day = date.slice(0, 10);
  const sorted = [...prices].sort((a, b) => a.valid_from.localeCompare(b.valid_from));
  let found = sorted[0]!;
  for (const p of sorted) if (p.valid_from <= day) found = p;
  return found.price_per_liter;
}

export const round = (n: number, digits: number) => {
  const f = 10 ** digits;
  return Math.round(n * f) / f;
};

/** Liters bought: exact value when given, otherwise amount divided by the dated price. */
export function computeLiters(amountDt: number, pricePerLiter: number, exact: number | null): number {
  return exact ?? round(amountDt / pricePerLiter, 2);
}

export function computeStats(fills: FuelFill[]): FuelStats {
  const sorted = [...fills].sort((a, b) => a.odometer_km - b.odometer_km || a.filled_at.localeCompare(b.filled_at));

  // Full-to-full: liters of every fill after a full tank, up to and including the next full tank.
  let totalL = 0, totalKm = 0, totalDt = 0, lastL100: number | null = null;
  let anchor: FuelFill | null = null;
  let pendingL = 0, pendingDt = 0;
  for (const f of sorted) {
    if (anchor) {
      pendingL += f.liters;
      pendingDt += f.amount_dt;
    }
    if (!f.full_tank) continue;
    if (anchor) {
      const km = f.odometer_km - anchor.odometer_km;
      if (km > 0) {
        totalL += pendingL; totalKm += km; totalDt += pendingDt;
        lastL100 = (pendingL / km) * 100;
      }
    }
    anchor = f;
    pendingL = 0;
    pendingDt = 0;
  }
  const avg = totalKm > 0 ? (totalL / totalKm) * 100 : null;

  const byMonth = new Map<string, { amount_dt: number; liters: number }>();
  for (const f of fills) {
    const m = f.filled_at.slice(0, 7);
    const cur = byMonth.get(m) ?? { amount_dt: 0, liters: 0 };
    cur.amount_dt += f.amount_dt;
    cur.liters += f.liters;
    byMonth.set(m, cur);
  }
  const monthly = [...byMonth.entries()]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([month, v]) => ({ month, amount_dt: round(v.amount_dt, 3), liters: round(v.liters, 2) }));

  return {
    avg_l_per_100km: avg === null ? null : round(avg, 2),
    last_l_per_100km: lastL100 === null ? null : round(lastL100, 2),
    dt_per_km: totalKm > 0 ? round(totalDt / totalKm, 3) : null,
    baseline_l_per_100km: BASELINE_L_PER_100KM,
    trend_vs_baseline_pct: avg === null ? null : round(((avg - BASELINE_L_PER_100KM) / BASELINE_L_PER_100KM) * 100, 1),
    monthly,
  };
}
