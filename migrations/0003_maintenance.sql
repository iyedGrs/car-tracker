-- Step 3: maintenance book, reminders, paperwork deadlines.
-- Intervals are NULL on purpose: the app ships no numbers from the manual, the owners fill them in.

CREATE TABLE item_types (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  key TEXT UNIQUE,            -- built-in item (translated by the app); NULL for custom items
  name TEXT,                  -- name of a custom item
  interval_km INTEGER CHECK (interval_km IS NULL OR interval_km > 0),
  interval_months INTEGER CHECK (interval_months IS NULL OR interval_months > 0),
  status_at_start TEXT NOT NULL DEFAULT 'check_soon' CHECK (status_at_start IN ('planned', 'check_soon')),
  planned_date TEXT,          -- date of the planned first service, if known
  active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE services (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  car_id INTEGER NOT NULL REFERENCES cars(id),
  date TEXT NOT NULL,
  km INTEGER NOT NULL,
  garage TEXT,
  total_cost REAL,
  notes TEXT,
  receipt_type TEXT,          -- content type of the receipt photo stored in R2, NULL if none
  added_by INTEGER NOT NULL REFERENCES users(id),
  paid_by INTEGER REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX services_date ON services (date DESC, km DESC);

CREATE TABLE service_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  service_id INTEGER NOT NULL REFERENCES services(id) ON DELETE CASCADE,
  item_type_id INTEGER NOT NULL REFERENCES item_types(id),
  detail TEXT,                -- part or oil used
  cost REAL
);
CREATE INDEX service_items_item ON service_items (item_type_id);
CREATE INDEX service_items_service ON service_items (service_id);

CREATE TABLE deadlines (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  car_id INTEGER NOT NULL REFERENCES cars(id),
  type TEXT NOT NULL CHECK (type IN ('insurance', 'vignette', 'inspection', 'licence')),
  label TEXT,                 -- e.g. whose licence
  due_date TEXT NOT NULL,
  updated_by INTEGER REFERENCES users(id)
);

-- Manual odometer readings, used to estimate km per week and the current km.
CREATE TABLE km_readings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  car_id INTEGER NOT NULL REFERENCES cars(id),
  date TEXT NOT NULL,
  km INTEGER NOT NULL,
  added_by INTEGER REFERENCES users(id)
);

INSERT INTO item_types (key, status_at_start) VALUES
  ('engine_oil', 'planned'), ('oil_filter', 'planned'), ('air_filter', 'planned'), ('spark_plugs', 'planned'),
  ('cabin_filter', 'check_soon'), ('fuel_filter', 'check_soon'), ('brake_pads', 'check_soon'),
  ('brake_fluid', 'check_soon'), ('coolant', 'check_soon'), ('battery', 'check_soon'),
  ('tyres', 'check_soon'), ('timing', 'check_soon');
