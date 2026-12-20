import { BASELINE_L_PER_100KM, round } from "./fuel";

/** Mahindra KUV100 tank, shown as 8 bars on the dashboard. */
export const TANK_CAPACITY_L = 35;
export const TANK_BARS = 8;
export const BAR_LITERS = TANK_CAPACITY_L / TANK_BARS; // 4.375 L per bar

/** Gauge and pump click-off are imprecise: within this many liters of the top counts as full. */
export const FULL_TOLERANCE_L = 3;
/** More than this above the capacity means the numbers entered cannot be right. */
export const OVER_TOLERANCE_L = 3;

export type TankVerdict = "full" | "partial" | "over";

export interface TankEstimate {
  before_l: number;
  added_l: number;
  after_l: number;
  verdict: TankVerdict;
}

/**
 * Estimates what the tank held before and after a fill-up.
 * `rangeKm` is the remaining range the car shows before filling; it is turned into liters
 * with the consumption (the app's average, or the baseline until it has one).
 */
export function estimateTank(rangeKm: number, addedLiters: number, lPer100km: number | null): TankEstimate {
  const rate = lPer100km && lPer100km > 0 ? lPer100km : BASELINE_L_PER_100KM;
  const before = Math.min(Math.max((rangeKm * rate) / 100, 0), TANK_CAPACITY_L);
  const after = before + addedLiters;
  const verdict: TankVerdict =
    after > TANK_CAPACITY_L + OVER_TOLERANCE_L ? "over" : after >= TANK_CAPACITY_L - FULL_TOLERANCE_L ? "full" : "partial";
  return { before_l: round(before, 1), added_l: round(addedLiters, 1), after_l: round(after, 1), verdict };
}

/** Liters inside bar `i` (0-based, from the empty side) for a tank holding `liters`: 0..BAR_LITERS. */
export const barFill = (liters: number, i: number) => Math.min(Math.max(liters - i * BAR_LITERS, 0), BAR_LITERS) / BAR_LITERS;
