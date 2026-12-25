import {
  ANALYTICS_WALLETS,
  CONNECTION_OUTCOMES,
  DIAGNOSTIC_OUTCOMES,
  type SdkConfig,
} from "@brim/contracts";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import type pg from "pg";
import { z } from "zod";
import { transaction } from "./db.js";
import type { ProjectRow } from "./access.js";
import { ApiError } from "./errors.js";
import type { Limit } from "./limits.js";
import { saveSdkLogs, sdkLogs, sourceOf, type ConnectionInsightsOptions } from "./insights.js";
import { readTransportConfig } from "./transport.js";

const CONFIG_TTL_SECONDS = 60;

/**
 * The publishable ID and Origin header are not authentication: a non-browser can
 * send any Origin. This response must therefore never contain anything secret.
 */
const KEPT_DIAGNOSTICS = 20;

/*
 * Anyone can copy a project ID and send reports for it, and nothing sent by a browser can
 * prove otherwise. So one address may only add so much to one project, which keeps a single
 * sender from filling the charts or pushing every real report out.
 */
const EVENTS_A_MINUTE = 30;
const LOGS_AN_HOUR = 10;
const TESTS_AN_HOUR = 10;

const report = z.strictObject({
  outcome: z.enum(DIAGNOSTIC_OUTCOMES),
  source: z.enum(["inline_customer", "dashboard_customer", "managed", "none"]),
  configRevision: z.int().min(0).max(2_000_000_000),
});

const connectionReport = z.strictObject({
  wallet: z.string().refine((value) => Object.hasOwn(ANALYTICS_WALLETS, value)),
  outcome: z.enum(CONNECTION_OUTCOMES),
  includeIpAddress: z.boolean().optional(),
});

export function publicRoutes(
  app: FastifyInstance,
  pool: pg.Pool,
  limit: Limit,
  hourly: Limit,
  rateLimit: number,
  insights: ConnectionInsightsOptions = {},
) {
  const config = { rateLimit: { max: rateLimit, timeWindow: "1 minute" } };

  /**
   * The one gate for SDK requests: a known, active project. Verifying sites is optional.
   * Once a project has a verified one, only its verified sites get through.
   */
  async function authorize(request: FastifyRequest, reply: FastifyReply) {
    const origin = request.headers.origin;
    reply.header("vary", "Origin");
    // Lets a browser read the error code. Errors carry no project data.
    if (origin) reply.header("access-control-allow-origin", origin);

    const { publicId } = request.params as { publicId: string };
    const { rows } = await pool.query<ProjectRow>("select * from projects where public_id = $1", [
      publicId,
    ]);
    const project = rows[0];
    if (!project) throw new ApiError(404, "INVALID_PROJECT", "Unknown project ID");

    const { rows: sites } = await pool.query<{ listed: boolean; allowed: boolean }>(
      `select count(*) > 0 as listed, coalesce(bool_or(origin = $2), false) as allowed
       from project_domains where project_id = $1 and status = 'verified'`,
      [project.id, origin ?? ""],
    );
    if (!origin || (sites[0]!.listed && !sites[0]!.allowed)) {
      throw new ApiError(403, "ORIGIN_UNVERIFIED", "This origin is not verified for the project");
    }
    if (project.status !== "active") {
      throw new ApiError(403, "PROJECT_DISABLED", "This project is disabled");
    }
    return { project, origin };
  }

  app.get("/v1/sdk/projects/:publicId/config", { config }, async (request, reply) => {
    const { project, origin } = await authorize(request, reply);
    const transport = await readTransportConfig(pool, project.id);
    reply.header("cache-control", `private, max-age=${CONFIG_TTL_SECONDS}`);
    return {
      schemaVersion: 1,
      publicId: project.public_id,
      configVersion: project.config_version,
      ttlSeconds: CONFIG_TTL_SECONDS,
      environment: project.environment,
      app: { name: project.name, origin },
      networks: project.networks as SdkConfig["networks"],
      walletConnect: {
        enabled: transport.enabled,
        customerProjectId: transport.enabled ? transport.walletConnectProjectId : null,
        managedBinding: null,
      },
      telemetry: { enabled: false },
    } satisfies SdkConfig;
  });

  // A JSON POST from another origin is preflighted. The POST itself does the checking.
  const preflight = async (request: FastifyRequest, reply: FastifyReply) => {
    return reply
      .status(204)
      .headers({
        vary: "Origin",
        "access-control-allow-origin": request.headers.origin ?? "",
        "access-control-allow-methods": "POST",
        "access-control-allow-headers": "content-type",
      })
      .send();
  };
  app.options("/v1/sdk/projects/:publicId/diagnostics", { config }, preflight);
  app.options("/v1/sdk/projects/:publicId/connection-events", { config }, preflight);
  app.options("/v1/sdk/projects/:publicId/logs", { config }, preflight);

  app.post("/v1/sdk/projects/:publicId/connection-events", { config }, async (request, reply) => {
    const { project } = await authorize(request, reply);
    await limit(`events:${project.id}:${request.ip}`, EVENTS_A_MINUTE);
    const body = connectionReport.safeParse(request.body);
    if (!body.success) throw new ApiError(400, "INVALID_REQUEST", "Invalid connection event");
    const hint = request.headers["sec-ch-ua-mobile"];
    const edge = request.headers["cf-ipcountry"];
    const { address, country, device } = sourceOf(
      request.ip,
      request.headers["user-agent"] ?? "",
      typeof hint === "string" ? hint : undefined,
      typeof edge === "string" ? edge : undefined,
      insights.countryForIp,
    );
    const ip = insights.retainIpAddresses && body.data.includeIpAddress ? address : null;
    await pool.query(
      `with totals as (
        insert into project_connection_counts (project_id, day, wallet, outcome)
        values ($1, (now() at time zone 'UTC')::date, $2, $3)
        on conflict (project_id, day, wallet, outcome)
        do update set count = project_connection_counts.count + 1
       ), sources as (
        insert into project_connection_sources (project_id, day, device, country)
        values ($1, (now() at time zone 'UTC')::date, $4, coalesce($5, ''))
        on conflict (project_id, day, device, country)
        do update set count = project_connection_sources.count + 1
       )
       insert into project_connection_ips (project_id, wallet, outcome, device, country, ip)
       select $1, $2, $3, $4, $5::text, $6::inet where $6::inet is not null`,
      [project.id, body.data.wallet, body.data.outcome, device, country, ip],
    );
    return reply.status(204).send();
  });

  app.post("/v1/sdk/projects/:publicId/logs", { config }, async (request, reply) => {
    const { project, origin } = await authorize(request, reply);
    await limit(`logs:${request.ip}`, 12);
    await hourly(`logs:${project.id}:${request.ip}`, LOGS_AN_HOUR);
    const body = sdkLogs.safeParse(request.body);
    if (!body.success) throw new ApiError(400, "INVALID_REQUEST", "Invalid SDK log report");
    const saved = await saveSdkLogs(pool, project.id, "sdk", origin, body.data.entries);
    return reply.status(201).send(saved);
  });

  app.post("/v1/sdk/projects/:publicId/diagnostics", { config }, async (request, reply) => {
    const { project, origin } = await authorize(request, reply);
    await hourly(`tests:${project.id}:${request.ip}`, TESTS_AN_HOUR);
    const body = report.safeParse(request.body);
    if (!body.success) throw new ApiError(400, "INVALID_REQUEST", "Not a diagnostic report");
    await transaction(pool, async (db) => {
      await db.query(
        `insert into project_diagnostics (project_id, origin, outcome, source, config_revision)
         values ($1, $2, $3, $4, $5)`,
        [project.id, origin, body.data.outcome, body.data.source, body.data.configRevision],
      );
      await db.query(
        `delete from project_diagnostics where project_id = $1 and id not in
         (select id from project_diagnostics where project_id = $1 order by id desc limit $2)`,
        [project.id, KEPT_DIAGNOSTICS],
      );
    });
    return reply.status(204).send();
  });
}
