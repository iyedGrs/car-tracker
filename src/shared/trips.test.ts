import { describe, expect, it } from "vitest";
import {
  arrivalOf, departureForRouting, estimateKm, fuelLeft, minutesBetween, refillNeeded, splitFuel, unloggedKm,
} from "./trips";

const stop = (depart_at: string, km: number | null, duration_min = 30, cancelled = false) => ({
  depart_at, km, duration_s: duration_min * 60, cancelled,
});
const real = [{ at: "2027-01-04T07:00", km: 140_000 }];

describe("arrivalOf", () => {
  it("adds the duration across midnight", () => {
    expect(arrivalOf(stop("2027-01-04T23:50", 5, 20))).toBe("2027-01-05T00:10");
    expect(minutesBetween("2027-01-04T23:50", "2027-01-05T00:10")).toBe(20);
  });
});

describe("estimateKm", () => {
  const stops = [stop("2027-01-04T08:00", 12), stop("2027-01-04T18:00", 8), stop("2027-01-04T09:00", 99, 30, true)];

  it("adds only stops that have arrived and are not cancelled", () => {
    expect(estimateKm(real, stops, "2027-01-04T12:00")).toEqual({ km: 140_012, estimated: true });
    expect(estimateKm(real, stops, "2027-01-04T19:00")).toEqual({ km: 140_020, estimated: true });
  });
  it("is not an estimate before the first arrival", () => {
    expect(estimateKm(real, stops, "2027-01-04T08:10")).toEqual({ km: 140_000, estimated: false });
  });
  it("lets a newer real number replace the estimate, even when lower", () => {
    const readings = [...real, { at: "2027-01-04T12:00", km: 140_009 }];
    expect(estimateKm(readings, stops, "2027-01-04T12:30")).toEqual({ km: 140_009, estimated: false });
    expect(estimateKm(readings, stops, "2027-01-04T19:00")).toEqual({ km: 140_017, estimated: true });
  });
  it("counts only the rest of a stop when the number is typed on the way", () => {
    const readings = [{ at: "2027-01-04T08:15", km: 140_006 }];
    expect(estimateKm(readings, [stop("2027-01-04T08:00", 12)], "2027-01-04T09:00").km).toBe(140_012);
  });
  it("ignores stops without km", () => {
    expect(estimateKm(real, [stop("2027-01-04T08:00", null)], "2027-01-04T12:00").km).toBe(140_000);
  });
});

describe("unloggedKm", () => {
  it("is the real difference minus logged km, negative when over-estimated", () => {
    const stops = [stop("2027-01-04T08:00", 12), stop("2027-01-05T08:00", 30)];
    const readings = [...real, { at: "2027-01-04T20:00", km: 140_020 }, { at: "2027-01-05T20:00", km: 140_045 }];
    expect(unloggedKm(readings, stops)).toBe(8 - 5);
  });
  it("skips stretches between real numbers that have no stop", () => {
    const readings = [{ at: "2026-12-01T07:00", km: 139_000 }, ...real, { at: "2027-01-04T20:00", km: 140_020 }];
    expect(unloggedKm(readings, [stop("2027-01-04T08:00", 12)])).toBe(8);
  });
});

describe("fuelLeft", () => {
  const full = { filled_at: "2027-01-04T07:00", odometer_km: 140_000, liters: 20, full_tank: true };

  it("starts from 35 L at a full tank and burns the average", () => {
    expect(fuelLeft([full], [], 140_100, 8)).toBe(27);
  });
  it("adds partial fills made afterwards", () => {
    const partial = { filled_at: "2027-01-05T07:00", odometer_km: 140_100, liters: 5, full_tank: false };
    expect(fuelLeft([full, partial], [], 140_100, 8)).toBe(32);
  });
  it("prefers a newer range reading and includes a fill made at that moment", () => {
    const level = { recorded_at: "2027-01-06T07:00", odometer_km: 140_200, liters: 6 };
    const partial = { filled_at: "2027-01-06T07:00", odometer_km: 140_200, liters: 10, full_tank: false };
    expect(fuelLeft([full, partial], [level], 140_250, 8)).toBe(12);
  });
  it("lets a full tank at the same moment win over the range reading", () => {
    const level = { recorded_at: full.filled_at, odometer_km: 140_000, liters: 4 };
    expect(fuelLeft([full], [level], 140_000, 8)).toBe(35);
  });
  it("never goes below zero and is unknown without a starting point", () => {
    expect(fuelLeft([full], [], 141_000, 8)).toBe(0);
    expect(fuelLeft([{ ...full, full_tank: false }], [], 140_100, 8)).toBeNull();
  });
});

describe("refillNeeded", () => {
  it("warns under 2 bars (8.75 L) after the planned km", () => {
    expect(refillNeeded(13, 50, 8)).toBe(false); // 9 L left
    expect(refillNeeded(12.5, 50, 8)).toBe(true); // 8.5 L left
  });
});

describe("splitFuel", () => {
  it("weights traffic delay and gives unlogged km their share", () => {
    const shares = splitFuel([{ km: 10, delay_s: 0 }, { km: 10, delay_s: 50 * 60 }], 10, 10);
    expect(shares.total_l).toBe(3);
    expect(shares.stops).toEqual([0.75, 1.5]);
    expect(shares.unlogged_l).toBe(0.75);
  });
  it("handles no km at all", () => {
    expect(splitFuel([], 0, 8)).toEqual({ total_l: 0, stops: [], unlogged_l: 0 });
  });
});

describe("departureForRouting", () => {
  it("keeps a future time and moves a past one to the same weekday ahead", () => {
    expect(departureForRouting("2027-01-04T18:00", "2027-01-04T12:00")).toBe("2027-01-04T18:00");
    expect(departureForRouting("2027-01-04T08:00", "2027-01-04T12:00")).toBe("2027-01-11T08:00");
  });
});
