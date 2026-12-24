import { betterAuth } from "better-auth";
import type pg from "pg";

/** Passwords, sessions and cookies are handled by Better Auth, not by us. */
export function createAuth(options: { pool: pg.Pool; secret: string; dashboardOrigin: string }) {
  return betterAuth({
    database: options.pool,
    secret: options.secret,
    // The dashboard proxies /api/auth to us, so cookies are first-party there.
    baseURL: options.dashboardOrigin,
    trustedOrigins: [options.dashboardOrigin],
    emailAndPassword: { enabled: true, minPasswordLength: 12 },
  });
}

export type Auth = ReturnType<typeof createAuth>;
