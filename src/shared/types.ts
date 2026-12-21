export type Language = "fr" | "en";

export interface User {
  id: number;
  email: string;
  name: string;
  language: Language;
}

export interface Car {
  id: number;
  model: string;
  year: number | null;
  fuel_type: string;
  plate: string | null;
  purchase_date: string | null;
  start_km: number;
}

export type CarInput = Pick<Car, "model" | "year" | "plate" | "purchase_date" | "start_km">;

export interface FuelFill {
  id: number;
  filled_at: string;
  odometer_km: number;
  amount_dt: number;
  liters: number;
  liters_exact: boolean;
  price_per_liter: number;
  full_tank: boolean;
  station: string | null;
  added_by: number;
  paid_by: number;
}

export interface FuelFillInput {
  filled_at: string;
  odometer_km: number;
  amount_dt: number;
  full_tank: boolean;
  station: string | null;
  liters: number | null;
  paid_by: number | null;
  /** Range the car showed before filling, when the user typed it. */
  range_km?: number;
}

export interface FuelStats {
  /** Average over all full-to-full segments, null until two full tanks exist. */
  avg_l_per_100km: number | null;
  last_l_per_100km: number | null;
  dt_per_km: number | null;
  baseline_l_per_100km: number;
  /** avg vs baseline, in percent (positive = worse than baseline). */
  trend_vs_baseline_pct: number | null;
  monthly: { month: string; amount_dt: number; liters: number }[];
}
