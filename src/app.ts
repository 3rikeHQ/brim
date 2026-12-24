import { resolveTxt as dnsResolveTxt } from "node:dns/promises";
import rateLimit from "@fastify/rate-limit";
import type { ApiErrorBody, ApiErrorCode } from "@brim/contracts";
import Fastify, { type FastifyError } from "fastify";
import type { Redis } from "ioredis";
import type pg from "pg";
import type { Auth } from "./auth.js";
import { ApiError } from "./errors.js";
import type { ConnectionInsightsOptions } from "./insights.js";
import { managementRoutes, type ResolveTxt } from "./management.js";
import { publicRoutes } from "./public.js";

export type AppOptions = {
  pool: pg.Pool;
  redis: Redis;
  auth: Auth;
  dashboardOrigin: string;
  resolveTxt?: ResolveTxt;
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

  await app.register(rateLimit, {
    global: false,
    redis: options.redis,
    nameSpace: options.rateLimitNamespace ?? "brim-rate:",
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
    const body: ApiErrorBody = { error: { code, message, requestId: request.id } };
    return reply.status(status).send(body);
  });

  app.route({
    method: ["GET", "POST"],
    url: "/api/auth/*",
    config: {
      rateLimit: {
        // Each page asks who is signed in, and behind the dashboard everyone shares one IP. So
        // reads have their own budget, and cannot use up the strict one that slows guessing.
        max: (request) => (request.method === "GET" ? 600 : 30),
        keyGenerator: (request) => `${request.method}:${request.ip}`,
        timeWindow: "1 minute",
      },
    },
    async handler(request, reply) {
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
    },
  });

  managementRoutes(app, {
    pool: options.pool,
    auth: options.auth,
    dashboardOrigin: options.dashboardOrigin,
    resolveTxt: options.resolveTxt ?? dnsResolveTxt,
  });
  publicRoutes(app, options.pool, options.publicRateLimit ?? 120, options.connectionInsights);

  app.get("/v1/status", async () => {
    await options.pool.query("select 1");
    await options.redis.ping();
    return { status: "ok" };
  });

  return app;
}
