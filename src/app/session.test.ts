import { afterEach, describe, expect, it, vi } from "vitest";
import { signedOut } from "./session";

const answer = (res: Partial<Response> | Error) =>
  vi.stubGlobal("fetch", vi.fn(async () => {
    if (res instanceof Error) throw res;
    return res;
  }));

describe("signedOut", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("is true when Access redirects the request to its sign-in page", async () => {
    answer({ type: "opaqueredirect" });
    expect(await signedOut()).toBe(true);
  });
  it("is false when the server answers, or the phone is offline", async () => {
    answer({ type: "basic", status: 500 });
    expect(await signedOut()).toBe(false);
    answer(new TypeError("Failed to fetch"));
    expect(await signedOut()).toBe(false);
  });
});
