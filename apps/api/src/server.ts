import { Redis } from "ioredis";
import { buildApp } from "./app.js";
import { createAuth } from "./auth.js";
import { createPool, migrate } from "./db.js";

function env(name: string) {
  const value = process.env[name];
  if (!value) throw new Error(`Missing environment variable ${name}`);
  return value;
}

const secret = env("AUTH_SECRET");
if (secret.length < 32) throw new Error("AUTH_SECRET must be at least 32 characters");

const dashboardOrigin = env("DASHBOARD_ORIGIN");
const pool = createPool(env("DATABASE_URL"));
await migrate(pool);
const app = await buildApp({
  pool,
  redis: new Redis(env("REDIS_URL")),
  auth: createAuth({ pool, secret, dashboardOrigin }),
  dashboardOrigin,
  logger: true,
});
await app.listen({ port: Number(process.env.PORT ?? 8787), host: "127.0.0.1" });
