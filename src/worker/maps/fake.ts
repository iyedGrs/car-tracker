// Offline stand-in for tests and local development: no key, no network, plausible figures.
import type { MapProvider, Point, SearchResult } from "./types";

const PLACES: SearchResult[] = [
  { name: "Café Ennasr", address: "Avenue Hedi Nouira, Ariana", lat: 36.857, lon: 10.165 },
  { name: "Lac 2", address: "Les Berges du Lac, Tunis", lat: 36.848, lon: 10.272 },
  { name: "La Marsa Plage", address: "La Marsa", lat: 36.882, lon: 10.33 },
  { name: "Centre Ville", address: "Avenue Habib Bourguiba, Tunis", lat: 36.8, lon: 10.184 },
];

const distanceKm = (a: Point, b: Point) => {
  const rad = Math.PI / 180;
  const x = (b.lon - a.lon) * rad * Math.cos(((a.lat + b.lat) / 2) * rad);
  return Math.hypot(x, (b.lat - a.lat) * rad) * 6371;
};

export const fake: MapProvider = {
  async search(query) {
    const q = query.toLowerCase();
    return PLACES.filter((p) => `${p.name} ${p.address}`.toLowerCase().includes(q));
  },
  async route(from, to, departAt) {
    const km = Math.round(distanceKm(from, to) * 13) / 10; // roads are longer than a straight line
    const hour = Number(departAt.slice(11, 13));
    const rush = (hour >= 7 && hour < 9) || (hour >= 17 && hour < 19);
    const free = Math.round((km / 30) * 3600);
    const delay = rush ? Math.round(free * 0.4) : 0;
    return { km, duration_s: free + delay, delay_s: delay, geometry: [[from.lat, from.lon], [to.lat, to.lon]] };
  },
  async tile() {
    return new Response('<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" fill="#e8ebe4" stroke="#d3d8cd"/></svg>', {
      headers: { "Content-Type": "image/svg+xml" },
    });
  },
};
