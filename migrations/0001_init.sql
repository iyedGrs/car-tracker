CREATE TABLE users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  language TEXT NOT NULL DEFAULT 'fr' CHECK (language IN ('fr', 'en')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE cars (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  model TEXT NOT NULL,
  year INTEGER,
  fuel_type TEXT NOT NULL DEFAULT 'sans_plomb',
  plate TEXT,
  purchase_date TEXT,
  start_km INTEGER NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE fuel_prices (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  fuel_type TEXT NOT NULL,
  price_per_liter REAL NOT NULL,
  valid_from TEXT NOT NULL,
  UNIQUE (fuel_type, valid_from)
);

-- Preloaded car and the regulated Tunisian sans plomb price (DT/L)
INSERT INTO cars (model, fuel_type, start_km) VALUES ('Mahindra KUV100 K6+', 'sans_plomb', 140000);
INSERT INTO fuel_prices (fuel_type, price_per_liter, valid_from) VALUES ('sans_plomb', 2.525, '2026-01-01');
