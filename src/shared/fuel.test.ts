import { describe, expect, it } from "vitest";
import { computeLiters, computeStats, priceAt } from "./fuel";
import type { FuelFill } from "./types";

const fill = (o: Partial<FuelFill>): FuelFill => ({
  id: 1, filled_at: "2027-01-01T10:00", odometer_km: 0, amount_dt: 0, liters: 0, liters_exact: false,
  price_per_liter: 2.525, full_tank: true, station: null, added_by: 1, paid_by: 1, ...o,
});

describe("priceAt", () => {
  const prices = [
    { price_per_liter: 2.525, valid_from: "2026-01-01" },
    { price_per_liter: 2.6, valid_from: "2027-03-01" },
  ];
  it("uses the price valid on the date", () => {
    expect(priceAt(prices, "2027-02-28T08:00")).toBe(2.525);
    expect(priceAt(prices, "2027-03-01T00:00")).toBe(2.6);
  });
  it("falls back to the oldest price for earlier dates, null when empty", () => {
    expect(priceAt(prices, "2020-01-01")).toBe(2.525);
    expect(priceAt([], "2027-01-01")).toBeNull();
  });
});

describe("computeLiters", () => {
  it("divides by price or uses exact liters", () => {
    expect(computeLiters(50.5, 2.525, null)).toBe(20);
    expect(computeLiters(50.5, 2.525, 19.8)).toBe(19.8);
  });
});

describe("computeStats", () => {
  it("has no consumption with a single full tank", () => {
    const s = computeStats([fill({ odometer_km: 140000, liters: 30, amount_dt: 75 })]);
    expect(s.avg_l_per_100km).toBeNull();
    expect(s.trend_vs_baseline_pct).toBeNull();
  });
  it("computes full-to-full consumption, counting partial fills in between", () => {
    const s = computeStats([
      fill({ id: 1, odometer_km: 1000, liters: 30, amount_dt: 75.75 }),
      fill({ id: 2, odometer_km: 1200, liters: 10, amount_dt: 25.25, full_tank: false }),
      fill({ id: 3, odometer_km: 1500, liters: 20, amount_dt: 50.5 }),
    ]);
    // (10 + 20) L over 500 km
    expect(s.avg_l_per_100km).toBe(6);
    expect(s.last_l_per_100km).toBe(6);
    expect(s.dt_per_km).toBe(0.152);
    expect(s.trend_vs_baseline_pct).toBe(-17.8);
  });
  it("groups monthly spend, newest first", () => {
    const s = computeStats([
      fill({ id: 1, filled_at: "2027-01-05T10:00", odometer_km: 1, amount_dt: 40, liters: 15.8 }),
      fill({ id: 2, filled_at: "2027-01-20T10:00", odometer_km: 2, amount_dt: 10, liters: 4 }),
      fill({ id: 3, filled_at: "2027-02-02T10:00", odometer_km: 3, amount_dt: 25, liters: 10 }),
    ]);
    expect(s.monthly).toEqual([
      { month: "2027-02", amount_dt: 25, liters: 10 },
      { month: "2027-01", amount_dt: 50, liters: 19.8 },
    ]);
  });
});
