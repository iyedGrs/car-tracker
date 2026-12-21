# Trips: day plan, km estimate and refuel warning

Date: 2026-12-21. Status: awaiting review.

## Goal

Know **when to refuel** and **where the fuel goes**, with as little typing as possible. The two users plan the day by tapping places; the app works out km and travel time.

Not included: cost sharing between users, GPS tracking, detecting the ignition, repeating or copying a day.

## Screens

A new **Trips** tab:

- **Fuel line** at the top: km planned today, range left, and a refill warning.
- **Day plan:** a start place (Home by default), then stops in order. Each stop shows departure time, km and duration. Stops can be added, removed, reordered, retimed or cancelled, including past ones when a change was forgotten.
- **Map** of the day's route.
- **History:** km by destination and time of day, time lost in traffic, and the fuel attributed to each.

Both users see and edit the same plan. French and English, like the rest of the app.

### Adding a stop

- A saved place (one tap).
- A one-off place: search by name, drop a pin, or use the current location (browser geolocation, asked only when tapped). It stays in the history and joins the saved list only if the user taps "Save".

## Data

- `places`: name, latitude, longitude, `saved` flag (one-off places are not saved).
- `trip_days`: date, start place.
- `trip_stops`: day, position, departure time, destination place, km, duration (s), traffic delay (s), cancelled flag, source of the figures (`provider`, `reused`, `manual`), route geometry.
- `fuel_levels`: time, odometer km, liters. Written when a user enters the range the car shows, on the fuel form or on the Trips tab. Today that range is used for the tank check and not stored.
- `km_readings` gains a recording time, so a reading can be ordered against trips on the same day.

Dates and times are Tunisia local time (`Africa/Tunis`).

A stop is **done** when departure time plus duration has passed and it is not cancelled. This is computed on read; no scheduled job.

Each stop's origin is the previous non-cancelled stop, or the day's start place. Changing the order, adding or cancelling a stop recomputes the affected routes.

## Calculations

Pure functions in `src/shared/trips.ts`.

**Current km** = latest real odometer number (manual reading, fill or service) + km of stops done since then. A new real number replaces the estimate, even when it is lower. The difference between two real numbers minus the logged km is shown as **unlogged** (or as over-estimated when negative).

Screens and maintenance reminders use this estimate and mark it as one. Stored readings are never overwritten by estimates.

**Fuel left** = last known level − km since × the car's average consumption (the 7.3 L/100 km baseline until there is one). The last known level is the newer of a full-tank fill (35 L) and a `fuel_levels` entry; partial fills after it are added. With neither, the app asks for the range.

**Refill warning:** shown when fuel left after today's remaining stops is under 2 bars (8.75 L). This reserve is a starting choice and can be changed.

**Where the fuel goes:** the fuel used in a period is split between stops by `km + 0.2 × delay in minutes`. Unlogged km take their share by km. The 0.2 weight is an assumption, not a measurement, and the screen says the split is an estimate.

## Maps provider

One interface in `src/worker/maps/`:

- `search(query, near)` → places with coordinates.
- `route(from, to, departAt)` → km, duration, traffic delay, geometry.
- Map tiles, served through the Worker.

`MAP_PROVIDER` (Worker variable, default `tomtom`) picks the implementation. `TOMTOM_API_KEY` is a Worker secret and never reaches the browser. Switching between built-in providers needs only the variable; a value set in the Cloudflare dashboard is overwritten by the next deploy unless `wrangler.jsonc` matches.

A future departure time gets TomTom's estimate for that time. A stop entered after it happened is estimated for the same weekday and time in the coming week, to get typical traffic.

The owner creates the TomTom account and key. Before relying on it, compare a few usual routes in Tunisia with what they know, and check current free-plan limits and terms, including for storing route results.

## Errors

- Provider unreachable or over its limit: the stop is saved, reusing the last figures for the same journey (marked as an estimate), or left without km for the user to type or retry.
- Search finds nothing: the user drops a pin.
- A stop without km is listed as such and excluded from totals.

## Testing

Unit tests for current km, unlogged km, fuel left, the warning threshold, the fuel split and the done rule. API tests use a fake provider, so tests never call TomTom.

## Build order

1. Saved places, day plan, one-off stops with search and map pin, km estimate, refill warning.
2. Route map for the day and the history view.
