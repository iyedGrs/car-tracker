import { afterEach, describe, expect, it, vi } from "vitest";
import { tomtom } from "./tomtom";

const calls: { url: URL; headers: Headers }[] = [];
const stubFetch = (body: unknown) =>
  vi.stubGlobal("fetch", async (url: URL, init?: RequestInit) => {
    calls.push({ url, headers: new Headers(init?.headers) });
    return new Response(JSON.stringify(body));
  });
afterEach(() => {
  calls.length = 0;
  vi.unstubAllGlobals();
});

const point = { lat: 36.8, lon: 10.18 };

// TomTom's search and routing answer 401 to a key sent as a header; the newer map tiles accept the header.
describe("tomtom key", () => {
  it("is in the address for search and routing", async () => {
    stubFetch({ results: [] });
    await tomtom("k").search("wardia", null);
    stubFetch({ routes: [{ summary: { lengthInMeters: 1000, travelTimeInSeconds: 60, trafficDelayInSeconds: 0 }, legs: [] }] });
    await tomtom("k").route(point, point, "2027-01-04T08:00");
    expect(calls.map((c) => c.url.searchParams.get("key"))).toEqual(["k", "k"]);
  });

  it("stays in a header for map tiles", async () => {
    stubFetch({});
    await tomtom("k").tile(12, 1, 1);
    expect(calls[0]!.headers.get("TomTom-Api-Key")).toBe("k");
    expect(calls[0]!.url.searchParams.has("key")).toBe(false);
  });
});
