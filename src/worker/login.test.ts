import { describe, expect, it } from "vitest";
import app from "./index";

describe("GET /api/login", () => {
  it("sends the browser back to the app once Access has let it through", async () => {
    const res = await app.request("/api/login", {}, {});
    expect(res.status).toBe(302);
    expect(res.headers.get("Location")).toBe("/");
  });
});
