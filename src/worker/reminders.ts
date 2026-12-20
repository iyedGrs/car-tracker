import type { Reminder, ReminderStatus } from "../shared/maintenance";

/** A deadline or reminder is "due soon" this many days ahead (paperwork rule from the spec). */
export const SOON_DAYS = 30;
/** A km limit is "due soon" when less than this share of the interval is left. */
export const SOON_KM_SHARE = 0.1;

export interface Reading {
  date: string; // YYYY-MM-DD
  km: number;
}

const DAY = 86_400_000;
const toTime = (d: string) => Date.parse(`${d}T00:00:00Z`);
const toDate = (t: number) => new Date(t).toISOString().slice(0, 10);
export const daysBetween = (from: string, to: string) => Math.round((toTime(to) - toTime(from)) / DAY);

export function addMonths(date: string, months: number): string {
  const [y, m, d] = date.split("-").map(Number);
  const total = (y as number) * 12 + (m as number) - 1 + months;
  const year = Math.floor(total / 12);
  const month = (total % 12) + 1;
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return toDate(Date.UTC(year, month - 1, Math.min(d as number, last)));
}

/** Average km per week from the first to the last reading; null when there is no usable span (under 7 days). */
export function kmPerWeek(readings: Reading[]): number | null {
  if (readings.length < 2) return null;
  const sorted = [...readings].sort((a, b) => a.date.localeCompare(b.date) || a.km - b.km);
  const first = sorted[0] as Reading;
  const last = sorted[sorted.length - 1] as Reading;
  const days = daysBetween(first.date, last.date);
  const km = last.km - first.km;
  if (days < 7 || km < 0) return null;
  return (km / days) * 7;
}

export interface ItemInput {
  item_type_id: number;
  interval_km: number | null;
  interval_months: number | null;
  status_at_start: "planned" | "check_soon";
  last: Reading | null;
}

export function computeReminder(item: ItemInput, today: string, currentKm: number, perWeek: number | null): Reminder {
  const base: Reminder = {
    item_type_id: item.item_type_id,
    status: "unknown",
    unknown_reason: null,
    last_date: item.last?.date ?? null,
    last_km: item.last?.km ?? null,
    due_km: null,
    due_date: null,
    estimated_date: null,
    km_left: null,
    days_left: null,
  };
  if (!item.last) return { ...base, unknown_reason: item.status_at_start };
  if (item.interval_km === null && item.interval_months === null) return { ...base, unknown_reason: "no_interval" };

  let status: ReminderStatus = "ok";
  const worsen = (s: ReminderStatus) => {
    if (s === "overdue" || (s === "due_soon" && status === "ok")) status = s;
  };
  const dueDates: string[] = [];

  if (item.interval_km !== null) {
    base.due_km = item.last.km + item.interval_km;
    base.km_left = base.due_km - currentKm;
    if (base.km_left <= 0) worsen("overdue");
    else if (base.km_left <= item.interval_km * SOON_KM_SHARE) worsen("due_soon");
    if (perWeek && perWeek > 0) {
      base.estimated_date = toDate(toTime(today) + Math.max(0, Math.ceil((base.km_left / perWeek) * 7)) * DAY);
      dueDates.push(base.estimated_date);
    }
  }
  if (item.interval_months !== null) {
    base.due_date = addMonths(item.last.date, item.interval_months);
    const left = daysBetween(today, base.due_date);
    if (left < 0) worsen("overdue");
    else if (left <= SOON_DAYS) worsen("due_soon");
    dueDates.push(base.due_date);
  }
  // A km limit expected within the soon window also counts as due soon.
  if (base.estimated_date && daysBetween(today, base.estimated_date) <= SOON_DAYS) worsen("due_soon");

  const earliest = dueDates.sort()[0];
  base.days_left = earliest ? daysBetween(today, earliest) : null;
  return { ...base, status };
}

export function deadlineStatus(dueDate: string, today: string): { status: "ok" | "due_soon" | "overdue"; days_left: number } {
  const days = daysBetween(today, dueDate);
  return { status: days < 0 ? "overdue" : days <= SOON_DAYS ? "due_soon" : "ok", days_left: days };
}
