import { describe, expect, it } from "vitest";
import { parseCarInput } from "../worker/validate";

describe("parseCarInput", () => {
  it("accepts the preloaded KUV100", () => {
    expect(parseCarInput({ model: "Mahindra KUV100 K6+", year: null, plate: null, purchase_date: null, start_km: 140000 })).not.toBeNull();
  });
  it("rejects negative km and bad dates", () => {
    expect(parseCarInput({ model: "x", start_km: -1 })).toBeNull();
    expect(parseCarInput({ model: "x", start_km: 1, purchase_date: "yesterday" })).toBeNull();
  });
});
