export interface Point { lat: number; lon: number }
export interface SearchResult extends Point { name: string; address: string }
export interface RouteResult { km: number; duration_s: number; delay_s: number; geometry: [number, number][] }

/** What the app needs from a maps service. Add one by implementing this and listing it in index.ts. */
export interface MapProvider {
  search(query: string, near: Point | null): Promise<SearchResult[]>;
  /** `departAt` is Tunisia local time, in the future. */
  route(from: Point, to: Point, departAt: string): Promise<RouteResult>;
  tile(z: number, x: number, y: number): Promise<Response>;
}

/** Keeps a line drawable without storing thousands of points. */
export function thin(points: [number, number][], max = 200): [number, number][] {
  if (points.length <= max) return points;
  const step = (points.length - 1) / (max - 1);
  return Array.from({ length: max }, (_, i) => points[Math.round(i * step)]!);
}
