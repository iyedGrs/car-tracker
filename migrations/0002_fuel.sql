CREATE TABLE fuel_fills (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  filled_at TEXT NOT NULL,            -- ISO date-time
  odometer_km INTEGER NOT NULL,
  amount_dt REAL NOT NULL,
  liters REAL NOT NULL,
  liters_exact INTEGER NOT NULL DEFAULT 0,  -- 1 when typed by the user, 0 when computed from the price
  price_per_liter REAL NOT NULL,      -- price used for the computation (or implied by exact liters)
  full_tank INTEGER NOT NULL DEFAULT 1,
  station TEXT,
  added_by INTEGER NOT NULL REFERENCES users(id),
  paid_by INTEGER NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_fuel_fills_odometer ON fuel_fills (odometer_km);
