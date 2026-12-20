import { describe, expect, it } from "vitest";
import { barFill, estimateTank, BAR_LITERS } from "./tank";

describe("estimateTank", () => {
  it("turns the range into liters and adds the fill", () => {
    const e = estimateTank(100, 20, 7);
    expect(e.before_l).toBe(7);
    expect(e.after_l).toBe(27);
    expect(e.verdict).toBe("partial");
  });
  it("calls it full near the top", () => {
    expect(estimateTank(180, 22, 7).verdict).toBe("full"); // 12.6 + 22 = 34.6
    expect(estimateTank(0, 32, 7).verdict).toBe("full");
  });
  it("flags impossible totals", () => {
    expect(estimateTank(200, 40, 7).verdict).toBe("over");
  });
  it("falls back to the baseline consumption", () => {
    expect(estimateTank(100, 10, null).before_l).toBe(7.3);
  });
  it("caps the level before at the tank size", () => {
    expect(estimateTank(2000, 1, 7).before_l).toBe(35);
  });
});

describe("barFill", () => {
  it("fills bars from the bottom", () => {
    expect(barFill(2 * BAR_LITERS + BAR_LITERS / 2, 0)).toBe(1);
    expect(barFill(2 * BAR_LITERS + BAR_LITERS / 2, 2)).toBe(0.5);
    expect(barFill(2 * BAR_LITERS + BAR_LITERS / 2, 3)).toBe(0);
  });
});
