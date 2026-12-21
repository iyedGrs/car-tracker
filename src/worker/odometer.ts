// The car's km: the latest real number plus the trips done since.
import { findConflict, placeEntries, type Candidate, type EntryKind, type OdometerEntry } from "../shared/odometer";
import { estimateKm, tunisNow, type TimedStop } from "../shared/trips";

// Services only have a date: the entry time counts when it is the same day.
const SERVICE_AT = `CASE WHEN date(created_at, '+1 hour') = date THEN strftime('%Y-%m-%dT%H:%M', created_at, '+1 hour') END`;

interface Row { kind: EntryKind; id: number; date: string; at: string | null; km: number }

/** Every typed odometer number, whatever form it came from. */
export async function loadEntries(db: D1Database): Promise<OdometerEntry[]> {
  const [car, rows] = await Promise.all([
    db.prepare("SELECT id, start_km, purchase_date FROM cars ORDER BY id LIMIT 1").first<{ id: number; start_km: number; purchase_date: string | null }>(),
    db.prepare(
      `SELECT 'reading' AS kind, id, date, CASE WHEN recorded_at NOT LIKE '%T23:59' THEN recorded_at END AS at, km FROM km_readings
       UNION ALL SELECT 'service', id, date, ${SERVICE_AT}, km FROM services
       UNION ALL SELECT 'fill', id, substr(filled_at, 1, 10), CASE WHEN length(filled_at) > 10 THEN substr(filled_at, 1, 16) END, odometer_km FROM fuel_fills`,
    ).all<Row>(),
  ]);
  const list: Row[] = rows.results;
  if (car) list.push({ kind: "purchase", id: car.id, date: car.purchase_date ?? "0000-01-01", at: null, km: car.start_km });
  return list.map((r) => ({ ...r, at: r.at ?? "", timed: !!r.at }));
}

export async function loadOdometer(db: D1Database, now = tunisNow()) {
  const [entries, stops] = await Promise.all([
    loadEntries(db),
    db.prepare("SELECT depart_at, km, duration_s, cancelled FROM trip_stops WHERE cancelled = 0").all<TimedStop>(),
  ]);
  const readings = placeEntries(entries);
  const estimate = estimateKm(readings, stops.results, now);
  return {
    readings,
    stops: stops.results,
    current_km: estimate.km,
    estimated: estimate.estimated,
    real_km: estimateKm(readings, [], now).km,
  };
}

/**
 * The answer to send when a typed number goes against the others, or null to carry on.
 * `force=1` in the address saves it anyway, after the user has seen the warning.
 */
export async function kmConflict(
  db: D1Database, force: string | undefined, candidate: Candidate, self?: { kind: EntryKind; id: number },
) {
  if (force === "1") return null;
  const others = (await loadEntries(db)).filter((e) => !(self && e.kind === self.kind && e.id === self.id));
  const hit = findConflict(others, candidate);
  return hit ? { error: "km_conflict" as const, conflict: { kind: hit.kind, date: hit.date, km: hit.km } } : null;
}
