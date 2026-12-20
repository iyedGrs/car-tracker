import { describe, expect, it } from "vitest";
import { parseFuelInput } from "./fuel";

const ok = { filled_at: "2027-01-05T10:30", odometer_km: 140500, amount_dt: 50, full_tank: true, station: " Agil ", liters: null, paid_by: null };

describe("parseFuelInput", () => {
  it("accepts a normal fill-up and trims the station", () => {
    expect(parseFuelInput(ok)).toEqual({ ...ok, station: "Agil" });
  });
  it("rejects bad amounts, dates, odometer and liters", () => {
    expect(parseFuelInput({ ...ok, amount_dt: 0 })).toBeNull();
    expect(parseFuelInput({ ...ok, filled_at: "hier" })).toBeNull();
    expect(parseFuelInput({ ...ok, odometer_km: 1.5 })).toBeNull();
    expect(parseFuelInput({ ...ok, liters: -2 })).toBeNull();
    expect(parseFuelInput({ ...ok, full_tank: "yes" })).toBeNull();
  });
});
