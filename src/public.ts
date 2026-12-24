import { DIAGNOSTIC_OUTCOMES, type SdkConfig } from "@3rike-connect/contracts";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import type pg from "pg";
import { z } from "zod";
import { transaction } from "./db.js";
import type { ProjectRow } from "./access.js";
import { ApiError } from "./errors.js";
import { readTransportConfig } from "./transport.js";

const CONFIG_TTL_SECONDS = 60;

/**
 * The publishable ID and Origin header are not authentication: a non-browser can
 * send any Origin. This response must therefore never contain anything secret.
 */
const KEPT_DIAGNOSTICS = 20;

const report = z.strictObject({
  outcome: z.enum(DIAGNOSTIC_OUTCOMES),
  source: z.enum(["inline_customer", "dashboard_customer", "managed", "none"]),
  configRevision: z.int().min(0).max(2_000_000_000),
});

export function publicRoutes(app: FastifyInstance, pool: pg.Pool, rateLimit: number) {
  const config = { rateLimit: { max: rateLimit, timeWindow: "1 minute" } };

  /** The one gate for SDK requests: a known, active project on a verified origin. */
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

    const verified = await pool.query(
      "select 1 from project_domains where project_id = $1 and origin = $2 and status = 'verified'",
      [project.id, origin ?? ""],
    );
    if (!origin || !verified.rowCount) {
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
  app.options("/v1/sdk/projects/:publicId/diagnostics", { config }, async (request, reply) => {
    return reply
      .status(204)
      .headers({
        vary: "Origin",
        "access-control-allow-origin": request.headers.origin ?? "",
        "access-control-allow-methods": "POST",
        "access-control-allow-headers": "content-type",
      })
      .send();
  });

  app.post("/v1/sdk/projects/:publicId/diagnostics", { config }, async (request, reply) => {
    const { project, origin } = await authorize(request, reply);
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
