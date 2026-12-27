import { Redis } from "ioredis";
import maxmind, { type CountryResponse } from "maxmind";
import { buildApp } from "./app.js";
import { createAuth } from "./auth.js";
import { createPool, migrate } from "./db.js";
import { resendCodes, type SendCode } from "./email.js";
import { pruneConnectionDetails } from "./insights.js";

function env(name: string) {
  const value = process.env[name];
  if (!value) throw new Error(`Missing environment variable ${name}`);
  return value;
}

const secret = env("AUTH_SECRET");
if (secret.length < 32) throw new Error("AUTH_SECRET must be at least 32 characters");

const dashboardOrigin = env("DASHBOARD_ORIGIN");
const internalSecret = env("INTERNAL_API_SECRET");
if (internalSecret.length < 32) {
  throw new Error("INTERNAL_API_SECRET must be at least 32 characters");
}
const resendKey = process.env.RESEND_API_KEY;
if (!resendKey && process.env.NODE_ENV === "production") {
  throw new Error("Missing environment variable RESEND_API_KEY");
}
// Without a key, on a developer's machine, the code is printed instead of sent.
const sendCode: SendCode = resendKey
  ? resendCodes({
      apiKey: resendKey,
      from: process.env.EMAIL_FROM || "Brim <no-reply@3rike.com>",
      origin: process.env.EMAIL_CODE_ORIGIN,
    })
  : async (email, code, purpose) => console.log(`Code to ${purpose} ${email}: ${code}`);
const googleId = process.env.GOOGLE_CLIENT_ID;
const googleSecret = process.env.GOOGLE_CLIENT_SECRET;
if (!googleId !== !googleSecret) {
  throw new Error("Set both GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET, or neither");
}
const google =
  googleId && googleSecret ? { clientId: googleId, clientSecret: googleSecret } : undefined;
const pool = createPool(env("DATABASE_URL"));
await migrate(pool);
await pruneConnectionDetails(pool);
const dbPath = process.env.BRIM_GEOIP_DATABASE;
const geo = dbPath ? await maxmind.open<CountryResponse>(dbPath) : undefined;
const app = await buildApp({
  pool,
  redis: new Redis(env("REDIS_URL")),
  auth: createAuth({ pool, secret, dashboardOrigin, sendCode, google }),
  dashboardOrigin,
  internalSecret,
  logger: true,
  trustProxy: process.env.BRIM_TRUSTED_PROXIES?.split(",")
    .map((value) => value.trim())
    .filter(Boolean),
  connectionInsights: {
    countryForIp: (ip) => geo?.get(ip)?.country?.iso_code,
    retainIpAddresses: process.env.BRIM_CAPTURE_IP_ADDRESSES === "true",
  },
});
const pruning = setInterval(
  () => {
    void pruneConnectionDetails(pool).catch((error: Error) => {
      app.log.error({ name: error.name }, "Connection data cleanup failed");
    });
  },
  60 * 60 * 1_000,
).unref();
app.addHook("onClose", async () => clearInterval(pruning));
for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => void app.close().then(() => process.exit(0)));
}
await app.listen({ port: Number(process.env.PORT ?? 8787), host: process.env.HOST ?? "127.0.0.1" });
