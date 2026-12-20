import { describe, expect, it } from "vitest";
import { addMonths, computeReminder, deadlineStatus, kmPerWeek } from "./reminders";
import { parseDeadline, parseItemType, parseService } from "./maintenanceValidate";

const item = (over: Partial<Parameters<typeof computeReminder>[0]> = {}) => ({
  item_type_id: 1, interval_km: 10000, interval_months: 12, status_at_start: "check_soon" as const,
  last: { date: "2027-01-05", km: 140500 }, ...over,
});

describe("kmPerWeek", () => {
  it("averages over the span", () => {
    expect(kmPerWeek([{ date: "2027-01-01", km: 1000 }, { date: "2027-01-15", km: 1200 }])).toBe(100);
  });
  it("is null with too little data", () => {
    expect(kmPerWeek([{ date: "2027-01-01", km: 1000 }])).toBeNull();
    expect(kmPerWeek([{ date: "2027-01-01", km: 1000 }, { date: "2027-01-03", km: 1100 }])).toBeNull();
  });
});

describe("addMonths", () => {
  it("clamps to the end of month", () => expect(addMonths("2027-01-31", 1)).toBe("2027-02-28"));
  it("crosses years", () => expect(addMonths("2027-11-15", 3)).toBe("2028-02-15"));
});

describe("computeReminder", () => {
  it("never done is unknown, keeping the planned flag", () => {
    const r = computeReminder(item({ last: null, status_at_start: "planned" }), "2027-01-01", 140000, null);
    expect(r.status).toBe("unknown");
    expect(r.unknown_reason).toBe("planned");
    expect(computeReminder(item({ last: null }), "2027-01-01", 140000, null).unknown_reason).toBe("check_soon");
  });
  it("done but no interval set is unknown", () => {
    expect(computeReminder(item({ interval_km: null, interval_months: null }), "2027-02-01", 141000, null).unknown_reason).toBe("no_interval");
  });
  it("is ok when both limits are far", () => {
    const r = computeReminder(item(), "2027-02-01", 141000, 100);
    expect(r.status).toBe("ok");
    expect(r.due_km).toBe(150500);
    expect(r.km_left).toBe(9500);
    expect(r.estimated_date).toBe("2028-11-27");
  });
  it("km limit overdue wins even if the date is fine", () => {
    expect(computeReminder(item(), "2027-02-01", 150600, null).status).toBe("overdue");
  });
  it("date limit overdue wins even if the km are fine", () => {
    expect(computeReminder(item(), "2028-02-01", 141000, null).status).toBe("overdue");
  });
  it("is due soon when little km is left", () => {
    expect(computeReminder(item(), "2027-02-01", 149600, null).status).toBe("due_soon");
  });
  it("is due soon when the estimated km date is within 30 days", () => {
    // 1500 km left of 10000 (above the 10% km threshold) at 500 km/week = 3 weeks
    const r = computeReminder(item({ interval_months: null }), "2027-02-01", 149000, 500);
    expect(r.km_left).toBe(1500);
    expect(r.status).toBe("due_soon");
    expect(r.estimated_date).toBe("2027-02-22");
    expect(computeReminder(item({ interval_months: null }), "2027-02-01", 149000, 100).status).toBe("ok");
  });
  it("is due soon within 30 days of the date limit", () => {
    expect(computeReminder(item({ interval_km: null }), "2027-12-20", 141000, null).status).toBe("due_soon");
  });
});

describe("deadlineStatus", () => {
  it("is due soon 30 days before", () => {
    expect(deadlineStatus("2027-03-01", "2027-01-30").status).toBe("due_soon");
    expect(deadlineStatus("2027-03-01", "2027-01-29").status).toBe("ok");
    expect(deadlineStatus("2027-03-01", "2027-03-02").status).toBe("overdue");
    expect(deadlineStatus("2027-03-01", "2027-03-01").status).toBe("due_soon");
  });
});

describe("validation", () => {
  it("parses a service and rejects duplicates and bad dates", () => {
    const ok = { date: "2027-01-05", km: 140500, garage: "Garage X", total_cost: 150.5, items: [{ item_type_id: 1 }, { item_type_id: 2, cost: 20 }] };
    expect(parseService(ok)?.items).toHaveLength(2);
    expect(parseService({ ...ok, items: [{ item_type_id: 1 }, { item_type_id: 1 }] })).toBeNull();
    expect(parseService({ ...ok, date: "2027-13-45" })).toBeNull();
    expect(parseService({ ...ok, total_cost: -1 })).toBeNull();
  });
  it("parses item types and deadlines", () => {
    expect(parseItemType({ interval_km: 10000, interval_months: null }, false)?.interval_km).toBe(10000);
    expect(parseItemType({ interval_km: 0 }, false)).toBeNull();
    expect(parseItemType({ interval_km: 5 }, true)).toBeNull(); // custom needs a name
    expect(parseDeadline({ type: "vignette", due_date: "2027-04-01" })).not.toBeNull();
    expect(parseDeadline({ type: "parking", due_date: "2027-04-01" })).toBeNull();
  });
});
