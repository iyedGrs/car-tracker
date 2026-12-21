# Car Tracker (KUV100)

Installable web app (PWA) to follow one car: fuel, maintenance, reminders. French and English. Free Cloudflare tiers only.

Stack: Vite + React (PWA), Cloudflare Worker + Hono API, D1 (SQLite), Cloudflare Access (email one-time code) for sign-in.

## Local development
```sh
npm install
cp .dev.vars.example .dev.vars      # DEV_USER_EMAIL skips Access locally
npm run db:migrate:local
npm run dev
```
Other scripts: `npm test`, `npm run typecheck`, `npm run build`.

## Deploy (needs the owner's Cloudflare account, not done yet)
0. `npx wrangler kv namespace create RECEIPTS`, put the id in `wrangler.jsonc` (receipt photos, binding `RECEIPTS`; KV is free and needs no card, unlike R2).
1. `npx wrangler d1 create car-tracker`, put the id in `wrangler.jsonc`, then `npm run db:migrate:remote`.
2. Set `ALLOWED_EMAILS` in `wrangler.jsonc` (the two users).
3. `npm run deploy`.
4. In Cloudflare Zero Trust (free plan), add a self-hosted Access application for the Worker URL with the One-time PIN login method and a policy allowing the two emails. Put the team domain and the application AUD tag in `ACCESS_TEAM_DOMAIN` / `ACCESS_AUD`, then redeploy. The Worker rejects any request without a valid Access token.

## Build plan
1. Skeleton and sign-in, car profile, FR/EN (this step)
2. Fuel log  3. Maintenance book and reminders  4. Dashboard, sharing details, CSV export

## Maintenance book and reminders (step 3)
- API under `/api/maintenance` (`src/worker/maintenance.ts`): services with items and a receipt photo (Workers KV, max 5 MB), item types with editable intervals, odometer readings, paperwork deadlines, and `GET /reminders`.
- No manual numbers are shipped: every interval starts empty and is filled in the app (Intervals tab). A reminder is due at whichever comes first, the km or the date. The date for a km limit is estimated from the average km per week (odometer readings, services and fill-ups, at least 7 days apart).
- Statuses: OK, due soon (30 days, or under 10% of the km interval left), overdue, unknown (never recorded or no interval). Paperwork is due soon 30 days before.
- The first service is not recorded as done: the oil, oil filter, air filter and spark plug items show as planned until a service is added.
- Translations are in `src/app/i18n/maintenance.{fr,en}.json` (own namespace).

## Trips (day plan and refuel warning)
- Save your places, plan the day's stops, and the app gets km and travel time with traffic, warns when to refuel and shows where the fuel went. Design: `docs/superpowers/specs/2026-12-21-trips-design.md`.
- Before deploying: create a free TomTom account and API key, run `npx wrangler secret put TOMTOM_API_KEY`, then `npm run db:migrate:remote`, then `npm run deploy`.
- `MAP_PROVIDER` in `wrangler.jsonc` picks the maps service. To add one, implement `MapProvider` in `src/worker/maps/` and list it in `index.ts`.
- The current km is now the last typed number plus the trips done since, shown with "≈".
