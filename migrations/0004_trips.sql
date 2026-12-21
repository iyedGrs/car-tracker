-- Trips: places, day plan and fuel levels. Only adds; existing rows are untouched.
CREATE TABLE places (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  lat REAL NOT NULL,
  lon REAL NOT NULL,
  saved INTEGER NOT NULL DEFAULT 1,
  is_home INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE trip_days (
  date TEXT PRIMARY KEY,
  start_place_id INTEGER NOT NULL REFERENCES places(id)
);

CREATE TABLE trip_stops (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  depart_at TEXT NOT NULL,            -- Tunisia local time, YYYY-MM-DDTHH:MM
  place_id INTEGER NOT NULL REFERENCES places(id),
  origin_place_id INTEGER REFERENCES places(id),
  routed_at TEXT,                     -- departure time the figures were asked for
  km REAL,
  duration_s INTEGER,
  delay_s INTEGER,
  cancelled INTEGER NOT NULL DEFAULT 0,
  source TEXT CHECK (source IN ('provider', 'reused', 'manual')),
  geometry TEXT                       -- JSON [[lat, lon], ...]
);
CREATE INDEX trip_stops_depart ON trip_stops (depart_at);

CREATE TABLE fuel_levels (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  recorded_at TEXT NOT NULL,
  odometer_km INTEGER NOT NULL,
  liters REAL NOT NULL,
  fill_id INTEGER REFERENCES fuel_fills(id) ON DELETE CASCADE
);

-- Lets a reading be ordered against trips of the same day.
ALTER TABLE km_readings ADD COLUMN recorded_at TEXT;
