import { describe, expect, it } from "vitest";
import { findConflict, placeEntries, type OdometerEntry } from "./odometer";

const entry = (km: number, date: string, time?: string, id = km): OdometerEntry => ({
  kind: "reading", id, km, date, at: `${date}T${time ?? "00:00"}`, timed: !!time,
});
const fill = entry(142_260, "2027-01-04", "23:42");

describe("placeEntries", () => {
  it("does not let a lower date-only number come after a timed one of the same day", () => {
    expect(placeEntries([fill, entry(142_000, "2027-01-04")])[1]!.at).toBe("2027-01-04T00:00");
  });
  it("puts a higher one after it", () => {
    expect(placeEntries([fill, entry(142_300, "2027-01-04")])[1]!.at).toBe("2027-01-04T23:42");
  });
  it("keeps the end of the day when nothing that day has a time", () => {
    expect(placeEntries([entry(142_000, "2027-01-04")])[0]!.at).toBe("2027-01-04T23:59");
  });
});

describe("findConflict", () => {
  const entries = [entry(142_320, "2027-01-01"), fill];
  it("finds a later number lower than an earlier one, and the reverse", () => {
    expect(findConflict(entries, { date: "2027-01-02", km: 142_100 })?.km).toBe(142_320);
    expect(findConflict(entries, { date: "2027-01-03", km: 142_400 })?.km).toBe(142_260);
  });
  it("accepts numbers in order", () => {
    expect(findConflict(entries, { date: "2027-01-05", km: 142_400 })).toBeNull();
  });
  it("compares times within a day only when both are known", () => {
    expect(findConflict([fill], { date: "2027-01-04", km: 142_000 })).toBeNull();
    expect(findConflict([fill], { date: "2027-01-04", at: "2027-01-04T23:50", km: 142_000 })?.km).toBe(142_260);
  });
});
