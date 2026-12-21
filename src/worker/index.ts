import { Hono } from "hono";
import { verifyAccessJwt } from "./access";
import { maintenance } from "./maintenance";
import { parseCarInput, parseLanguage } from "./validate";
import { fuelRoutes } from "./fuel";
import { trips } from "./trips";
import { odometerRoutes } from "./odometerRoutes";
import { kmConflict } from "./odometer";
import type { MapsEnv } from "./maps";
import { dashboard, exportRoutes } from "./dashboard";
import type { Car, User } from "../shared/types";

interface Env extends MapsEnv {
  DB: D1Database;
  RECEIPTS: KVNamespace;
  ALLOWED_EMAILS: string;
  ACCESS_TEAM_DOMAIN: string;
  ACCESS_AUD: string;
  /** Local development only (.dev.vars): skips Cloudflare Access. */
  DEV_USER_EMAIL?: string;
}

const app = new Hono<{ Bindings: Env; Variables: { user: User } }>();

// The app sends a signed-out browser here: Access asks for the email code first, then this returns it.
app.get("/api/login", (c) => c.redirect("/"));

// Sign-in: Cloudflare Access sends the one-time email code and forwards a signed JWT.
app.use("/api/*", async (c, next) => {
  const email =
    c.env.DEV_USER_EMAIL?.toLowerCase() ??
    (await verifyAccessJwt(c.req.header("Cf-Access-Jwt-Assertion"), c.env.ACCESS_TEAM_DOMAIN, c.env.ACCESS_AUD));
  if (!email) return c.json({ error: "unauthenticated" }, 401);

  const allowed = c.env.ALLOWED_EMAILS.split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);
  if (!allowed.includes(email)) return c.json({ error: "forbidden" }, 403);

  await c.env.DB.prepare("INSERT OR IGNORE INTO users (email, name) VALUES (?, ?)")
    .bind(email, email.split("@")[0])
    .run();
  const user = await c.env.DB.prepare("SELECT id, email, name, language FROM users WHERE email = ?")
    .bind(email)
    .first<User>();
  if (!user) return c.json({ error: "unauthenticated" }, 401);
  c.set("user", user);
  await next();
});

app.get("/api/me", (c) => c.json(c.get("user")));

app.put("/api/me", async (c) => {
  const body = (await c.req.json().catch(() => null)) as { language?: unknown; name?: unknown } | null;
  const language = parseLanguage(body?.language);
  const name = typeof body?.name === "string" && body.name.trim() ? body.name.trim().slice(0, 60) : null;
  if (!language && !name) return c.json({ error: "invalid" }, 400);
  const user = c.get("user");
  await c.env.DB.prepare("UPDATE users SET language = ?, name = ? WHERE id = ?")
    .bind(language ?? user.language, name ?? user.name, user.id)
    .run();
  return c.json({ ...user, language: language ?? user.language, name: name ?? user.name });
});

app.get("/api/car", async (c) => {
  const car = await c.env.DB.prepare(
    "SELECT id, model, year, fuel_type, plate, purchase_date, start_km FROM cars ORDER BY id LIMIT 1",
  ).first<Car>();
  return car ? c.json(car) : c.json({ error: "not_found" }, 404);
});

app.put("/api/car", async (c) => {
  const input = parseCarInput(await c.req.json().catch(() => null));
  if (!input) return c.json({ error: "invalid" }, 400);
  const car = await c.env.DB.prepare("SELECT id, start_km, purchase_date FROM cars ORDER BY id LIMIT 1")
    .first<{ id: number; start_km: number; purchase_date: string | null }>();
  // Only when the number or its date changes, so renaming the car never asks.
  if (car && (car.start_km !== input.start_km || car.purchase_date !== input.purchase_date)) {
    const conflict = await kmConflict(c.env.DB, c.req.query("force"), { date: input.purchase_date ?? "0000-01-01", km: input.start_km }, { kind: "purchase", id: car.id });
    if (conflict) return c.json(conflict, 409);
  }
  const res = await c.env.DB.prepare(
    "UPDATE cars SET model = ?, year = ?, plate = ?, purchase_date = ?, start_km = ?, updated_at = datetime('now') WHERE id = (SELECT id FROM cars ORDER BY id LIMIT 1)",
  )
    .bind(input.model, input.year, input.plate, input.purchase_date, input.start_km)
    .run();
  if (!res.meta.changes) return c.json({ error: "not_found" }, 404);
  return c.json({ ok: true });
});

app.route("/api/maintenance", maintenance);
app.route("/api/fuel", fuelRoutes);
app.route("/api/dashboard", dashboard);
app.route("/api/export", exportRoutes);
app.route("/api/trips", trips);
app.route("/api/odometer", odometerRoutes);

export default app;
