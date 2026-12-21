// The car's km: the latest real number plus the trips done since.
import { estimateKm, tunisNow, type OdometerReading, type TimedStop } from "../shared/trips";

// Services only have a date: use the entry time when it is the same day, else the end of the day.
const SERVICE_AT = `CASE WHEN date(created_at, '+1 hour') = date THEN strftime('%Y-%m-%dT%H:%M', created_at, '+1 hour') ELSE date || 'T23:59' END`;

export async function loadOdometer(db: D1Database, now = tunisNow()) {
  const [car, real, stops] = await Promise.all([
    db.prepare("SELECT start_km, purchase_date FROM cars ORDER BY id LIMIT 1").first<{ start_km: number; purchase_date: string | null }>(),
    db.prepare(
      `SELECT COALESCE(recorded_at, date || 'T23:59') AS at, km FROM km_readings
       UNION ALL SELECT ${SERVICE_AT} AS at, km FROM services
       UNION ALL SELECT CASE WHEN length(filled_at) = 10 THEN filled_at || 'T23:59' ELSE substr(filled_at, 1, 16) END AS at, odometer_km AS km FROM fuel_fills`,
    ).all<OdometerReading>(),
    db.prepare("SELECT depart_at, km, duration_s, cancelled FROM trip_stops WHERE cancelled = 0").all<TimedStop>(),
  ]);
  const readings = real.results;
  if (car) readings.push({ at: `${car.purchase_date ?? "0000-01-01"}T00:00`, km: car.start_km });
  const estimate = estimateKm(readings, stops.results, now);
  return {
    readings,
    stops: stops.results,
    current_km: estimate.km,
    estimated: estimate.estimated,
    real_km: estimateKm(readings, [], now).km,
  };
}
