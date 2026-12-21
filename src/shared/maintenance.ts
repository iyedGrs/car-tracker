export type ReminderStatus = "ok" | "due_soon" | "overdue" | "unknown";
export type DeadlineType = "insurance" | "vignette" | "inspection" | "licence";
export const DEADLINE_TYPES: readonly DeadlineType[] = ["insurance", "vignette", "inspection", "licence"];

export interface ItemType {
  id: number;
  key: string | null;
  name: string | null;
  interval_km: number | null;
  interval_months: number | null;
  status_at_start: "planned" | "check_soon";
  planned_date: string | null;
  active: number;
}

export interface ItemTypeInput {
  name?: string | null;
  interval_km: number | null;
  interval_months: number | null;
  status_at_start: "planned" | "check_soon";
  planned_date: string | null;
  active: boolean;
}

export interface ServiceItemInput {
  item_type_id: number;
  detail: string | null;
  cost: number | null;
}

export interface ServiceInput {
  date: string;
  km: number;
  garage: string | null;
  total_cost: number | null;
  notes: string | null;
  paid_by: number | null;
  items: ServiceItemInput[];
}

export interface ServiceItem extends ServiceItemInput {
  id: number;
}

export interface Service extends Omit<ServiceInput, "items"> {
  id: number;
  receipt_type: string | null;
  added_by: number;
  added_by_name: string;
  paid_by_name: string | null;
  items: ServiceItem[];
}

export interface DeadlineInput {
  type: DeadlineType;
  label: string | null;
  due_date: string;
}

export interface Deadline extends DeadlineInput {
  id: number;
  status: Exclude<ReminderStatus, "unknown">;
  days_left: number;
}

export interface Reminder {
  item_type_id: number;
  status: ReminderStatus;
  /** Why the status is unknown: never done and planned, never done and to check, or no interval set. */
  unknown_reason: "planned" | "check_soon" | "no_interval" | null;
  last_date: string | null;
  last_km: number | null;
  due_km: number | null;
  due_date: string | null;
  /** Date the km limit is expected to be reached, from the average km per week. */
  estimated_date: string | null;
  km_left: number | null;
  days_left: number | null;
}

export interface RemindersResponse {
  today: string;
  current_km: number;
  /** True when trips were added on top of the last typed number. */
  current_km_estimated: boolean;
  /** Last typed odometer number. */
  real_km: number;
  km_per_week: number | null;
  reminders: Reminder[];
  deadlines: Deadline[];
}

export interface Person {
  id: number;
  name: string;
}
