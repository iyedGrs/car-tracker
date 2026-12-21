import { round } from "./fuel";
import type { ReminderStatus } from "./maintenance";

export interface CostEntry {
  date: string; // YYYY-MM-DD or ISO date-time
  amount: number;
  paid_by: number;
}

export interface MonthSplit {
  month: string; // YYYY-MM
  total: number;
  by_person: { user_id: number; amount: number }[];
}

/** Spending per month and per payer, newest month first, limited to the latest `limit` months. */
export function monthlySplit(entries: CostEntry[], limit = 12): MonthSplit[] {
  const months = new Map<string, Map<number, number>>();
  for (const e of entries) {
    const m = e.date.slice(0, 7);
    const people = months.get(m) ?? new Map<number, number>();
    people.set(e.paid_by, (people.get(e.paid_by) ?? 0) + e.amount);
    months.set(m, people);
  }
  return [...months.entries()]
    .sort(([a], [b]) => b.localeCompare(a))
    .slice(0, limit)
    .map(([month, people]) => {
      const by_person = [...people.entries()].sort(([a], [b]) => a - b).map(([user_id, amount]) => ({ user_id, amount: round(amount, 3) }));
      return { month, total: round(by_person.reduce((s, p) => s + p.amount, 0), 3), by_person };
    });
}

/** Total cost divided by km driven since the car was registered in the app; null when no km were driven. */
export function costPerKm(totalCost: number, startKm: number, currentKm: number): number | null {
  const km = currentKm - startKm;
  return km > 0 ? round(totalCost / km, 3) : null;
}

export interface DueItem {
  kind: "service" | "paperwork";
  /** Built-in item key or paperwork type, translated by the app. */
  key: string | null;
  /** Name of a custom service item, or the label of a paperwork deadline. */
  name: string | null;
  status: Exclude<ReminderStatus, "ok" | "unknown">;
  days_left: number | null;
  km_left: number | null;
  due_date: string | null;
}

export interface DashboardData {
  current_km: number;
  current_km_estimated: boolean;
  real_km: number;
  due_soon: DueItem[];
  last_l_per_100km: number | null;
  avg_l_per_100km: number | null;
  fuel_this_month: number;
  month: string;
  total_cost: number;
  fuel_cost: number;
  service_cost: number;
  cost_per_km: number | null;
  users: { id: number; name: string }[];
  split: MonthSplit[];
}
