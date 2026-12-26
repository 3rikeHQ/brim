import { Resolver } from "node:dns/promises";
import rateLimit from "@fastify/rate-limit";
import type { ApiErrorBody, ApiErrorCode } from "@brim/contracts";
import Fastify, { type FastifyError, type FastifyReply, type FastifyRequest } from "fastify";
import type { Redis } from "ioredis";
import type pg from "pg";
import type { Auth } from "./auth.js";
import { hashToken } from "./challenge.js";
import { ApiError } from "./errors.js";
import type { ConnectionInsightsOptions } from "./insights.js";
import { slidingWindow } from "./limits.js";
import { managementRoutes, type ResolveTxt } from "./management.js";
import { publicRoutes } from "./public.js";

export type AppOptions = {
  pool: pg.Pool;
  redis: Redis;
  auth: Auth;
  dashboardOrigin: string;
  /** Sent by the dashboard's server with everything it forwards. */
  internalSecret: string;
  resolveTxt?: ResolveTxt;
  keyRateLimit?: number;
  userRateLimit?: number;
  publicRateLimit?: number;
  rateLimitNamespace?: string;
  logger?: boolean;
  trustProxy?: string[];
  connectionInsights?: ConnectionInsightsOptions;
};

export async function buildApp(options: AppOptions) {
  // Bodies and headers are never logged.
  const app = Fastify({
    logger: options.logger ?? false,
    bodyLimit: 16 * 1024,
    trustProxy: options.trustProxy ?? false,
  });

  const namespace = options.rateLimitNamespace ?? "brim-rate:";
  const limit = slidingWindow(options.redis, `${namespace}sliding:`);

  await app.register(rateLimit, {
    global: false,
    redis: options.redis,
    nameSpace: namespace,
  });

  // The dashboard's routes and sign-in are answered only for the dashboard's own server.
  const expected = hashToken(options.internalSecret);
  app.addHook("onRequest", async (request) => {
    const route = request.routeOptions.url;
    if (!route?.startsWith("/internal/") && !route?.startsWith("/api/auth/")) return;
    // Comparing hashes takes the same time however much of a guess is right.
    const sent = request.headers["x-brim-dashboard"];
    if (typeof sent !== "string" || hashToken(sent) !== expected) {
      throw new ApiError(403, "FORBIDDEN", "Use the dashboard");
    }
  });

  app.setErrorHandler((error: FastifyError | ApiError, request, reply) => {
    let status = 500;
    let code: ApiErrorCode = "INTERNAL";
    let message = "Something went wrong";
    if (error instanceof ApiError) {
      ({ status, code, message } = error);
    } else if (error.statusCode === 429) {
      [status, code, message] = [429, "RATE_LIMITED", "Too many requests"];
    } else if (error.statusCode && error.statusCode < 500) {
      [status, code, message] = [error.statusCode, "INVALID_REQUEST", error.message];
    } else {
      request.log.error({ name: error.name, code: error.code }, "unhandled error");
    }
    if (error instanceof ApiError && error.retryAfter) {
      reply.header("retry-after", error.retryAfter);
    }
    const body: ApiErrorBody = { error: { code, message, requestId: request.id } };
    return reply.status(status).send(body);
  });

  async function auth(request: FastifyRequest, reply: FastifyReply) {
    const headers = new Headers();
    for (const [key, value] of Object.entries(request.headers)) {
      if (value !== undefined && key !== "content-length") headers.set(key, String(value));
    }
    const response = await options.auth.handler(
      new Request(new URL(request.url, options.dashboardOrigin), {
        method: request.method,
        headers,
        body: request.body ? JSON.stringify(request.body) : undefined,
      }),
    );
    reply.status(response.status);
    for (const [key, value] of response.headers) {
      if (key !== "set-cookie") reply.header(key, value);
    }
    const cookies = response.headers.getSetCookie();
    if (cookies.length) reply.header("set-cookie", cookies);
    return reply.send(await response.text());
  }

  // Each page asks who is signed in, and behind the dashboard everyone shares one IP. So reads
  // have their own roomy fixed window, and cannot use up the sliding one that slows guessing.
  app.get("/api/auth/*", { config: { rateLimit: { max: 600, timeWindow: "1 minute" } } }, auth);
  app.post(
    "/api/auth/*",
    {
      // The dashboard passes on who is signing in. Without it, everyone shares the proxy's IP.
      onRequest: (request) =>
        limit(`sign-in:${request.headers["x-brim-client-ip"] ?? request.ip}`, 30),
    },
    auth,
  );

  // Asked before anyone is signed in, so the dashboard knows which buttons to show.
  app.get("/internal/sign-in-methods", async () => ({
    google: Boolean(options.auth.options.socialProviders?.google),
  }));

  // A name server that never answers must not hold a request open.
  const dns = new Resolver({ timeout: 3_000, tries: 2 });

  managementRoutes(app, {
    pool: options.pool,
    auth: options.auth,
    dashboardOrigin: options.dashboardOrigin,
    limit,
    resolveTxt: options.resolveTxt ?? ((name) => dns.resolveTxt(name)),
    keyRateLimit: options.keyRateLimit ?? 120,
    userRateLimit: options.userRateLimit ?? 300,
  });
  publicRoutes(
    app,
    options.pool,
    limit,
    slidingWindow(options.redis, `${namespace}hourly:`, 3_600_000),
    options.publicRateLimit ?? 120,
    options.connectionInsights,
  );

  app.get(
    "/v1/status",
    { config: { rateLimit: { max: 120, timeWindow: "1 minute" } } },
    async () => {
      await options.pool.query("select 1");
      await options.redis.ping();
      return { status: "ok" };
    },
  );

  return app;
}
