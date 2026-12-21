// Trip calculations. Times are Tunisia local "YYYY-MM-DDTHH:MM" strings, so they sort as text.
import { round } from "./fuel";
import { BAR_LITERS, TANK_CAPACITY_L } from "./tank";

export const RESERVE_L = 2 * BAR_LITERS; // refill warning under 2 bars
/** Each minute stuck in traffic weighs like this many extra km when splitting fuel. An assumption. */
export const DELAY_KM_PER_MIN = 0.2;

export interface TimedStop {
  depart_at: string;
  km: number | null;
  duration_s: number | null;
  cancelled: boolean;
}
export interface OdometerReading {
  at: string;
  km: number;
}

// Tunisia has no daylight saving, so plain UTC arithmetic on the local string is safe.
const toMs = (local: string) => Date.parse(`${local.length === 10 ? `${local}T00:00` : local.slice(0, 16)}Z`);
const fromMs = (ms: number) => new Date(ms).toISOString().slice(0, 16);

export const tunisNow = (now = new Date()) => fromMs(now.getTime() + 3_600_000);
export const addMinutes = (local: string, min: number) => fromMs(toMs(local) + min * 60_000);
export const minutesBetween = (a: string, b: string) => (toMs(b) - toMs(a)) / 60_000;
export const arrivalOf = (s: { depart_at: string; duration_s: number | null }) =>
  addMinutes(s.depart_at, Math.round((s.duration_s ?? 0) / 60));

export const isDone = (s: TimedStop, now: string) => !s.cancelled && arrivalOf(s) <= now;

/** Km of a stop driven after `at`: all of it, none, or the remaining share by time. */
function kmAfter(s: TimedStop, at: string): number {
  const arrival = arrivalOf(s);
  if (arrival <= at) return 0;
  if (s.depart_at >= at) return s.km ?? 0;
  return ((s.km ?? 0) * minutesBetween(at, arrival)) / minutesBetween(s.depart_at, arrival);
}

const sortReadings = (readings: OdometerReading[]) =>
  [...readings].sort((a, b) => a.at.localeCompare(b.at) || a.km - b.km);

/** Latest real odometer number plus the km of the stops done since then. */
export function estimateKm(readings: OdometerReading[], stops: TimedStop[], now: string): { km: number; estimated: boolean } {
  const last = sortReadings(readings).at(-1);
  if (!last) return { km: 0, estimated: false };
  const added = Math.round(stops.filter((s) => isDone(s, now)).reduce((sum, s) => sum + kmAfter(s, last.at), 0));
  return { km: last.km + added, estimated: added > 0 };
}

/**
 * Real km not covered by logged stops, over the stretches between real numbers that contain a stop.
 * Negative when the trips added up to more than the car really drove.
 */
export function unloggedKm(readings: OdometerReading[], stops: TimedStop[], since = ""): number {
  const sorted = sortReadings(readings);
  let total = 0;
  for (let i = 1; i < sorted.length; i++) {
    const from = sorted[i - 1]!, to = sorted[i]!;
    if (to.at < since) continue;
    const inside = stops.filter((s) => !s.cancelled && s.km !== null && s.depart_at >= from.at && s.depart_at < to.at);
    if (inside.length) total += to.km - from.km - inside.reduce((sum, s) => sum + (s.km ?? 0), 0);
  }
  return Math.round(total);
}

export interface FillPoint {
  filled_at: string;
  odometer_km: number;
  liters: number;
  full_tank: boolean;
}
export interface LevelPoint {
  recorded_at: string;
  odometer_km: number;
  liters: number;
}

/**
 * Fuel in the tank now: the newest known level (full tank or range reading), plus later partial
 * fills, minus the km since at the car's average. Null when there is no starting point.
 */
export function fuelLeft(fills: FillPoint[], levels: LevelPoint[], currentKm: number, lPer100km: number): number | null {
  const anchors = [
    ...levels.map((l) => ({ at: l.recorded_at, km: l.odometer_km, liters: l.liters, full: false })),
    ...fills.filter((f) => f.full_tank).map((f) => ({ at: f.filled_at, km: f.odometer_km, liters: TANK_CAPACITY_L, full: true })),
  ].sort((a, b) => a.at.localeCompare(b.at) || Number(a.full) - Number(b.full));
  const anchor = anchors.at(-1);
  if (!anchor) return null;
  const added = fills
    .filter((f) => !f.full_tank && (anchor.full ? f.filled_at > anchor.at : f.filled_at >= anchor.at))
    .reduce((sum, f) => sum + f.liters, 0);
  const burnt = (Math.max(currentKm - anchor.km, 0) * lPer100km) / 100;
  return round(Math.min(Math.max(anchor.liters + added - burnt, 0), TANK_CAPACITY_L), 1);
}

export const refillNeeded = (leftL: number, plannedKm: number, lPer100km: number) =>
  leftL - (plannedKm * lPer100km) / 100 < RESERVE_L;

/** Splits the fuel burnt between stops (by km and traffic delay) and the unlogged km (by km). */
export function splitFuel(stops: { km: number; delay_s: number }[], unlogged: number, lPer100km: number) {
  const extra = Math.max(unlogged, 0);
  const totalKm = stops.reduce((s, x) => s + x.km, 0) + extra;
  const weights = stops.map((x) => x.km + (DELAY_KM_PER_MIN * x.delay_s) / 60);
  const totalWeight = weights.reduce((s, w) => s + w, 0) + extra;
  const totalL = (totalKm * lPer100km) / 100;
  const share = (w: number) => (totalWeight > 0 ? round((totalL * w) / totalWeight, 2) : 0);
  return { total_l: round(totalL, 2), stops: weights.map(share), unlogged_l: share(extra) };
}

/** The maps service only predicts traffic ahead: a past time is asked for the same weekday to come. */
export function departureForRouting(departAt: string, now: string): string {
  let at = departAt;
  while (at <= now) at = addMinutes(at, 7 * 24 * 60);
  return at;
}
