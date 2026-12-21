import type { TripDay, TripHistory } from "../../shared/trip-types";

export interface Found { name: string; address: string; lat: number; lon: number }

async function req<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  const res = await fetch(`/api/trips${path}`, {
    method,
    body: body === undefined ? undefined : JSON.stringify(body),
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as T;
}

export const tripsApi = {
  day: (date: string | null) => req<TripDay>(date ? `/day?date=${date}` : "/day"),
  setStart: (date: string, start_place_id: number) => req("/day", "PUT", { date, start_place_id }),
  addPlace: (p: { name: string; lat: number; lon: number; saved: boolean }) => req<{ id: number }>("/places", "POST", p),
  setHome: (id: number) => req(`/places/${id}`, "PUT", { home: true }),
  removePlace: (id: number) => req(`/places/${id}`, "DELETE"),
  addStop: (date: string, time: string, place_id: number) => req("/stops", "POST", { date, time, place_id }),
  updateStop: (id: number, change: { time?: string; cancelled?: boolean; km?: number }) => req(`/stops/${id}`, "PUT", change),
  deleteStop: (id: number) => req(`/stops/${id}`, "DELETE"),
  retryStop: (id: number) => req(`/stops/${id}/retry`, "POST"),
  swap: (a: number, b: number) => req("/swap", "POST", { a, b }),
  setRange: (range_km: number) => req("/fuel-level", "POST", { range_km }),
  search: (q: string) => req<Found[]>(`/search?q=${encodeURIComponent(q)}`),
  history: () => req<TripHistory>("/history"),
};
