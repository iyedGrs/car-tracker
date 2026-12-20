import { describe, expect, it } from "vitest";
import { costPerKm, monthlySplit } from "./dashboard";
import { csvCell, toCsv } from "./csv";

describe("monthlySplit", () => {
  it("groups by month and payer, newest first", () => {
    const r = monthlySplit([
      { date: "2027-01-05T10:00", amount: 50, paid_by: 1 },
      { date: "2027-01-20", amount: 30.5, paid_by: 2 },
      { date: "2027-01-21", amount: 10, paid_by: 1 },
      { date: "2026-12-30", amount: 40, paid_by: 2 },
    ]);
    expect(r.map((m) => m.month)).toEqual(["2027-01", "2026-12"]);
    expect(r[0]).toEqual({ month: "2027-01", total: 90.5, by_person: [{ user_id: 1, amount: 60 }, { user_id: 2, amount: 30.5 }] });
  });
  it("keeps only the latest months", () => {
    const e = Array.from({ length: 15 }, (_, i) => ({ date: `2026-${String(i % 12 + 1).padStart(2, "0")}-01`, amount: 1, paid_by: 1 }));
    expect(monthlySplit(e, 3)).toHaveLength(3);
  });
});

describe("costPerKm", () => {
  it("divides by km driven since start", () => expect(costPerKm(300, 140000, 140400)).toBe(0.75));
  it("is null without km driven", () => expect(costPerKm(300, 140000, 140000)).toBeNull());
});

describe("csv", () => {
  it("quotes commas, quotes and newlines", () => {
    expect(csvCell('Garage "Ben", Tunis')).toBe('"Garage ""Ben"", Tunis"');
    expect(csvCell("a\nb")).toBe('"a\nb"');
  });
  it("neutralises formulas", () => expect(csvCell("=SUM(A1)")).toBe("'=SUM(A1)"));
  it("keeps numbers, null and booleans", () => {
    expect(csvCell(-3)).toBe("-3");
    expect(csvCell(null)).toBe("");
    expect(csvCell(true)).toBe("1");
  });
  it("starts with a BOM and uses CRLF", () => expect(toCsv([["a", "b"], [1, 2]])).toBe("\uFEFFa,b\r\n1,2\r\n"));
});
