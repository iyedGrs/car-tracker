import { thin, type MapProvider } from "./types";

const BASE = "https://api.tomtom.com";

export function tomtom(key: string): MapProvider {
  const get = async (path: string, params: Record<string, string>) => {
    if (!key) throw new Error("TOMTOM_API_KEY is not set");
    const url = new URL(`${BASE}${path}`);
    for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
    // Search and routing only read the key from the address; the map tiles take a header. Neither URL is logged.
    const tiles = path.startsWith("/maps/");
    if (!tiles) url.searchParams.set("key", key);
    const res = await fetch(url, tiles ? { headers: { "TomTom-Api-Key": key } } : undefined);
    if (!res.ok) throw new Error(`TomTom ${res.status}`);
    return res;
  };

  return {
    async search(query, near) {
      const res = await get(`/search/2/search/${encodeURIComponent(query)}.json`, {
        countrySet: "TN", limit: "8", typeahead: "true",
        ...(near ? { lat: String(near.lat), lon: String(near.lon) } : {}),
      });
      const body = (await res.json()) as {
        results: { poi?: { name?: string }; address?: { freeformAddress?: string }; position: { lat: number; lon: number } }[];
      };
      return body.results.map((r) => ({
        name: r.poi?.name ?? r.address?.freeformAddress ?? query,
        address: r.address?.freeformAddress ?? "",
        lat: r.position.lat,
        lon: r.position.lon,
      }));
    },

    async route(from, to, departAt) {
      const res = await get(`/routing/1/calculateRoute/${from.lat},${from.lon}:${to.lat},${to.lon}/json`, {
        traffic: "true", travelMode: "car", departAt: `${departAt}:00+01:00`, computeTravelTimeFor: "all",
      });
      const body = (await res.json()) as {
        routes: {
          summary: { lengthInMeters: number; travelTimeInSeconds: number; trafficDelayInSeconds: number; noTrafficTravelTimeInSeconds?: number };
          legs: { points: { latitude: number; longitude: number }[] }[];
        }[];
      };
      const route = body.routes[0];
      if (!route) throw new Error("TomTom returned no route");
      const s = route.summary;
      // Delay against empty roads includes the usual rush hour, which "trafficDelayInSeconds" leaves out.
      const delay = s.noTrafficTravelTimeInSeconds === undefined ? s.trafficDelayInSeconds : s.travelTimeInSeconds - s.noTrafficTravelTimeInSeconds;
      return {
        km: Math.round(s.lengthInMeters / 100) / 10,
        duration_s: s.travelTimeInSeconds,
        delay_s: Math.max(delay, 0),
        geometry: thin(route.legs.flatMap((l) => l.points.map((p): [number, number] => [p.latitude, p.longitude]))),
      };
    },

    tile: (z, x, y) =>
      get(`/maps/orbis/display/raster/tile/${z}/${x}/${y}`, { apiVersion: "2", style: "street-light", tileSize: "256" }),
  };
}
