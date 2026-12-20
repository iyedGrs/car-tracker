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
1. `npx wrangler d1 create car-tracker`, put the id in `wrangler.jsonc`, then `npm run db:migrate:remote`.
2. Set `ALLOWED_EMAILS` in `wrangler.jsonc` (the two users).
3. `npm run deploy`.
4. In Cloudflare Zero Trust (free plan), add a self-hosted Access application for the Worker URL with the One-time PIN login method and a policy allowing the two emails. Put the team domain and the application AUD tag in `ACCESS_TEAM_DOMAIN` / `ACCESS_AUD`, then redeploy. The Worker rejects any request without a valid Access token.

## Build plan
1. Skeleton and sign-in, car profile, FR/EN (this step)
2. Fuel log  3. Maintenance book and reminders  4. Dashboard, sharing details, CSV export
