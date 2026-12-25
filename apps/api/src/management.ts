import {
  ANALYTICS_WALLETS,
  isWalletConnectProjectId,
  type ConnectionAnalytics,
  type ConnectionIpSample,
  type ConnectionReport,
  type ProjectEnvironment,
  type SdkLogReport,
} from "@brim/contracts";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import type pg from "pg";
import { z } from "zod";
import {
  assertCanManage,
  audit,
  notFound,
  requireMember,
  requireProject,
  type ProjectRow,
} from "./access.js";
import type { Auth } from "./auth.js";
import {
  createChallenge,
  createPublicId,
  createSecretKey,
  hashToken,
  recordName,
} from "./challenge.js";
import { transaction } from "./db.js";
import { ApiError } from "./errors.js";
import type { Limit } from "./limits.js";
import {
  IP_RETENTION_DAYS,
  loadSources,
  LOG_RETENTION_DAYS,
  saveSdkLogs,
  sdkLogs,
} from "./insights.js";
import { canonicalOrigin, isLocalhost } from "./origins.js";
import { readTransportConfig } from "./transport.js";

const MAX_ACTIVE_KEYS = 10;
const ACTIVITY_LIMIT = 50;

export type ResolveTxt = (name: string) => Promise<string[][]>;

type Deps = {
  resolveTxt: ResolveTxt;
  pool: pg.Pool;
  auth: Auth;
  dashboardOrigin: string;
  limit: Limit;
  /** Requests a minute for one secret key, and for one signed-in person on the dashboard. */
  keyRateLimit: number;
  userRateLimit: number;
};

const uuid = z.uuid();
const name = z.string().trim().min(1).max(100);
const networks = z
  .array(z.enum(["testnet", "mainnet"]))
  .min(1)
  .max(2);
const createProject = z.strictObject({
  name,
  environment: z.enum(["development", "staging", "production"]),
  networks,
});
const updateProject = z.strictObject({ name: name.optional(), networks: networks.optional() });
const updateTransport = z.strictObject({
  enabled: z.boolean(),
  walletConnectProjectId: z
    .string()
    .refine(isWalletConnectProjectId, "Not a WalletConnect project ID")
    .optional(),
  revision: z.int().min(0),
});
const analyticsDays = z
  .enum(["7", "30"])
  .default("7")
  .transform((value): ConnectionAnalytics["days"] => (value === "30" ? 30 : 7));

function parse<T>(schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success) {
    const issue = result.error.issues[0];
    throw new ApiError(
      400,
      "INVALID_REQUEST",
      `${issue?.path.join(".") || "request"}: ${issue?.message}`,
    );
  }
  return result.data;
}

function analyticsRange(request: FastifyRequest) {
  const days = parse(analyticsDays, (request.query as { days?: unknown }).days);
  const now = new Date();
  const today = now.toISOString().slice(0, 10);
  now.setUTCDate(now.getUTCDate() - days + 1);
  return { days, today, start: now.toISOString().slice(0, 10) };
}

type AnalyticsTotals = Record<ConnectionReport["outcome"], number>;
type OverviewProject = {
  id: string;
  name: string;
  team: string;
  environment: ProjectEnvironment;
  totals: AnalyticsTotals;
};

type OverviewRow =
  | (Omit<OverviewProject, "totals"> & {
      outcome: ConnectionReport["outcome"] | null;
      count: number;
    })
  | (ConnectionAnalytics["counts"][number] & { id: null });

const view = (p: ProjectRow) => ({
  id: p.id,
  organizationId: p.organization_id,
  publicId: p.public_id,
  name: p.name,
  environment: p.environment,
  status: p.status,
  networks: p.networks,
  createdAt: p.created_at,
});

/**
 * Two surfaces share these handlers. `/v1` is the API merchants call, and takes only a secret
 * key. `/internal` belongs to the dashboard, takes only a signed-in session, and may change
 * whenever the dashboard does.
 */
const MERCHANT = "/v1";
const DASHBOARD = "/internal";

export function managementRoutes(app: FastifyInstance, deps: Deps) {
  const { pool } = deps;

  type Handler = (request: FastifyRequest, reply: FastifyReply) => Promise<unknown>;
  const onBoth =
    (method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE") => (path: string, handler: Handler) => {
      for (const base of [MERCHANT, DASHBOARD]) {
        // Merchants' servers have their own addresses, so guesses at keys are limited by address.
        // The dashboard's requests all arrive from its proxy, and are limited per person.
        const config = base === MERCHANT ? { rateLimit: { max: 300, timeWindow: "1 minute" } } : {};
        app.route({ method, url: base + path, handler, config });
      }
    };
  const shared = {
    get: onBoth("GET"),
    post: onBoth("POST"),
    put: onBoth("PUT"),
    patch: onBoth("PATCH"),
    delete: onBoth("DELETE"),
  };

  /**
   * Keeps other websites off the dashboard's routes. A browser sends Origin on writes and
   * cross-site reads, and marks its own same-origin reads with Sec-Fetch-Site. A program
   * outside a browser can send either, so the session is what actually protects these.
   */
  function fromDashboard(request: FastifyRequest) {
    const { origin } = request.headers;
    if (origin !== undefined) return origin === deps.dashboardOrigin;
    return request.method === "GET" && request.headers["sec-fetch-site"] === "same-origin";
  }

  async function userId(request: FastifyRequest) {
    if (!fromDashboard(request)) {
      throw new ApiError(403, "FORBIDDEN", "Untrusted request origin");
    }
    const headers = new Headers();
    if (request.headers.cookie) headers.set("cookie", request.headers.cookie);
    const session = await deps.auth.api.getSession({ headers });
    if (!session) throw new ApiError(401, "UNAUTHENTICATED", "Sign in first");
    await deps.limit(`user:${session.user.id}`, deps.userRateLimit);
    return session.user.id;
  }

  const param = (request: FastifyRequest, key: string) =>
    parse(uuid, (request.params as Record<string, string>)[key]);

  /** The project whose secret key signed this request, or null when it carries none. */
  async function keyHolder(request: FastifyRequest) {
    const { authorization } = request.headers;
    if (authorization === undefined) return null;
    const secret = /^Bearer (\S+)$/i.exec(authorization)?.[1];
    const { rows } = await pool.query<{ id: string; project_id: string }>(
      `update project_api_keys set last_used_at = now()
       where token_hash = $1 and revoked_at is null returning id, project_id`,
      [hashToken(secret ?? "")],
    );
    if (!rows[0]) throw new ApiError(401, "UNAUTHENTICATED", "Unknown or revoked secret key");
    await deps.limit(`key:${rows[0].id}`, deps.keyRateLimit);
    return { actor: `key:${rows[0].id}`, projectId: rows[0].project_id };
  }

  /** Loads the project for a member on the dashboard, or for a server holding its own key. */
  async function readable(request: FastifyRequest) {
    const id = param(request, "id");
    if (!request.routeOptions.url?.startsWith(`${MERCHANT}/`)) {
      const user = await userId(request);
      return { user, project: await requireProject(pool, id, user) };
    }
    const key = await keyHolder(request);
    if (!key) throw new ApiError(401, "UNAUTHENTICATED", "Send a secret key");
    if (key.projectId !== id) throw notFound();
    const { rows } = await pool.query<ProjectRow>("select * from projects where id = $1", [id]);
    return { user: key.actor, project: { ...rows[0]!, role: "admin" as const } };
  }

  async function managed(request: FastifyRequest) {
    const { user, project } = await readable(request);
    assertCanManage(project.role, project.environment);
    return { user, project };
  }

  /** For what a leaked key must not do: mint or revoke keys, or switch the project off. */
  async function managedByPerson(request: FastifyRequest) {
    const user = await userId(request);
    const project = await requireProject(pool, param(request, "id"), user);
    assertCanManage(project.role, project.environment);
    return { user, project };
  }

  const byKey = (actor: string) => actor.startsWith("key:");
  const idNeedsPerson = () =>
    new ApiError(403, "FORBIDDEN", "Only a signed-in person can change the WalletConnect ID");

  const bumpConfig = (db: pg.PoolClient, projectId: string) =>
    db.query("update projects set config_version = config_version + 1 where id = $1", [projectId]);

  app.get("/internal/organizations", async (request) => {
    const user = await userId(request);
    const { rows } = await pool.query(
      `select o.id, o.name, m.role from organizations o
       join memberships m on m.organization_id = o.id where m.user_id = $1 order by o.created_at`,
      [user],
    );
    return { organizations: rows };
  });

  app.post("/internal/organizations", async (request, reply) => {
    const user = await userId(request);
    const body = parse(z.strictObject({ name }), request.body);
    const id = await transaction(pool, async (db) => {
      const { rows } = await db.query<{ id: string }>(
        "insert into organizations (name) values ($1) returning id",
        [body.name],
      );
      const id = rows[0]!.id;
      await db.query(
        "insert into memberships (organization_id, user_id, role) values ($1, $2, 'owner')",
        [id, user],
      );
      await audit(db, id, null, user, "organization.created");
      return id;
    });
    return reply.status(201).send({ id, name: body.name, role: "owner" });
  });

  app.get("/internal/organizations/:orgId/projects", async (request) => {
    const user = await userId(request);
    const organization = param(request, "orgId");
    await requireMember(pool, organization, user);
    const { rows } = await pool.query<
      ProjectRow & { verified_sites: number; last_test: string | null }
    >(
      `select p.*,
       (select count(*)::int from project_domains
        where project_id = p.id and status = 'verified') as verified_sites,
       (select outcome from project_diagnostics
        where project_id = p.id order by id desc limit 1) as last_test
       from projects p where organization_id = $1 order by created_at`,
      [organization],
    );
    return {
      projects: rows.map((p) => ({
        ...view(p),
        verifiedSites: p.verified_sites,
        lastTest: p.last_test,
      })),
    };
  });

  app.post("/internal/organizations/:orgId/projects", async (request, reply) => {
    const user = await userId(request);
    const organization = param(request, "orgId");
    const role = await requireMember(pool, organization, user);
    const body = parse(createProject, request.body);
    assertCanManage(role, body.environment);
    const project = await transaction(pool, async (db) => {
      const { rows } = await db.query<ProjectRow>(
        `insert into projects (organization_id, public_id, name, environment, networks)
         values ($1, $2, $3, $4, $5) returning *`,
        [organization, createPublicId(), body.name, body.environment, [...new Set(body.networks)]],
      );
      const project = rows[0]!;
      await audit(db, organization, project.id, user, "project.created");
      return project;
    });
    return reply.status(201).send(view(project));
  });

  shared.get("/projects/:id", async (request) => {
    const { project } = await readable(request);
    const domains = await pool.query(
      `select id, origin, status, verified_at as "verifiedAt" from project_domains
       where project_id = $1 and status <> 'revoked' order by created_at`,
      [project.id],
    );
    return {
      ...view(project),
      role: project.role,
      domains: domains.rows,
    };
  });

  shared.patch("/projects/:id", async (request) => {
    const { user, project } = await managed(request);
    const body = parse(updateProject, request.body);
    return transaction(pool, async (db) => {
      const { rows } = await db.query<ProjectRow>(
        `update projects set name = coalesce($2, name), networks = coalesce($3, networks),
         config_version = config_version + 1 where id = $1 returning *`,
        [project.id, body.name ?? null, body.networks ? [...new Set(body.networks)] : null],
      );
      await audit(db, project.organization_id, project.id, user, "project.updated");
      return view(rows[0]!);
    });
  });

  app.post("/internal/projects/:id/disable", async (request) => {
    const { user, project } = await managedByPerson(request);
    await transaction(pool, async (db) => {
      await db.query("update projects set status = 'disabled' where id = $1", [project.id]);
      await bumpConfig(db, project.id);
      await audit(db, project.organization_id, project.id, user, "project.disabled");
    });
    return { status: "disabled" };
  });

  shared.get("/projects/:id/activity", async (request) => {
    const { project } = await readable(request);
    const { rows } = await pool.query(
      `select a.id, a.action, a.created_at as "at",
       case when k.id is not null then 'key' else 'person' end as "actorType",
       coalesce(k.name, u.email) as actor
       from audit_events a
       left join "user" u on u.id = a.actor_user_id
       left join project_api_keys k on 'key:' || k.id = a.actor_user_id
       where a.project_id = $1 order by a.id desc limit $2`,
      [project.id, ACTIVITY_LIMIT],
    );
    return { activity: rows };
  });

  app.get("/internal/projects/:id/keys", async (request) => {
    const { project } = await managedByPerson(request);
    const { rows } = await pool.query(
      `select id, name, hint, created_at as "createdAt", last_used_at as "lastUsedAt"
       from project_api_keys where project_id = $1 and revoked_at is null order by created_at`,
      [project.id],
    );
    return { keys: rows };
  });

  app.post("/internal/projects/:id/keys", async (request, reply) => {
    const { user, project } = await managedByPerson(request);
    const body = parse(z.strictObject({ name }), request.body);
    const secret = createSecretKey();
    const key = await transaction(pool, async (db) => {
      // Holding the project row keeps two requests from both passing the limit.
      await db.query("select 1 from projects where id = $1 for update", [project.id]);
      const active = await db.query(
        "select 1 from project_api_keys where project_id = $1 and revoked_at is null",
        [project.id],
      );
      if (active.rowCount! >= MAX_ACTIVE_KEYS) {
        throw new ApiError(
          409,
          "CONFLICT",
          "Revoke a key first: 10 is the most a project can hold",
        );
      }
      const { rows } = await db.query(
        `insert into project_api_keys (project_id, name, token_hash, hint) values ($1, $2, $3, $4)
         returning id, name, hint, created_at as "createdAt", last_used_at as "lastUsedAt"`,
        [project.id, body.name, secret.hash, secret.hint],
      );
      await audit(db, project.organization_id, project.id, user, "key.created");
      return rows[0];
    });
    return reply
      .status(201)
      .header("cache-control", "no-store")
      .send({ ...key, secret: secret.value });
  });

  app.delete("/internal/projects/:id/keys/:keyId", async (request, reply) => {
    const { user, project } = await managedByPerson(request);
    const keyId = param(request, "keyId");
    await transaction(pool, async (db) => {
      const revoked = await db.query(
        `update project_api_keys set revoked_at = now()
         where id = $1 and project_id = $2 and revoked_at is null`,
        [keyId, project.id],
      );
      if (!revoked.rowCount) throw notFound();
      await audit(db, project.organization_id, project.id, user, "key.revoked");
    });
    return reply.status(204).send();
  });

  shared.get("/projects/:id/transport-config", async (request) => {
    const { project } = await readable(request);
    return readTransportConfig(pool, project.id);
  });

  shared.get("/projects/:id/analytics", async (request, reply) => {
    const { project } = await readable(request);
    const { days, today, start } = analyticsRange(request);
    const { rows: counts } = await pool.query<ConnectionAnalytics["counts"][number]>(
      `select to_char(day, 'YYYY-MM-DD') as day, wallet, outcome, count::float8 as count
       from project_connection_counts
       where project_id = $1 and day between $2::date and $3::date
       order by day, wallet, outcome`,
      [project.id, start, today],
    );
    reply.header("cache-control", "no-store");
    const sources = await loadSources(pool, start, today, { projectId: project.id });
    return {
      start,
      days,
      walletNames: ANALYTICS_WALLETS,
      counts,
      sources,
    } satisfies ConnectionAnalytics;
  });

  app.get("/internal/analytics", async (request, reply) => {
    const user = await userId(request);
    const { days, today, start } = analyticsRange(request);
    // Return the daily wallet counts and the per-project totals from one database snapshot.
    const { rows } = await pool.query<OverviewRow>(
      `select p.id, p.name, o.name as team, p.environment,
       to_char(c.day, 'YYYY-MM-DD') as day, c.wallet, c.outcome,
       coalesce(sum(c.count), 0)::float8 as count
       from memberships m
       join organizations o on o.id = m.organization_id
       join projects p on p.organization_id = o.id
       left join project_connection_counts c on c.project_id = p.id
        and c.day between $2::date and $3::date
       where m.user_id = $1
       group by grouping sets (
        (p.id, p.name, o.name, p.environment, c.outcome),
        (c.day, c.wallet, c.outcome)
       )
       having p.id is not null or c.day is not null`,
      [user, start, today],
    );
    const counts: ConnectionAnalytics["counts"] = [];
    const projects = new Map<string, OverviewProject>();
    for (const row of rows) {
      if (row.id === null) {
        const { day, wallet, outcome, count } = row;
        counts.push({ day, wallet, outcome, count });
        continue;
      }
      const { id, name, team, environment, outcome, count } = row;
      const project = projects.get(id) ?? {
        id,
        name,
        team,
        environment,
        totals: { connected: 0, abandoned: 0, failed: 0 },
      };
      if (outcome) project.totals[outcome] = count;
      projects.set(id, project);
    }
    reply.header("cache-control", "no-store");
    const sources = await loadSources(pool, start, today, { userId: user });
    return {
      start,
      days,
      walletNames: ANALYTICS_WALLETS,
      counts,
      sources,
      projects: [...projects.values()],
    };
  });

  app.get("/internal/projects/:id/analytics/ip-addresses", async (request, reply) => {
    const user = await userId(request);
    const project = await requireProject(pool, param(request, "id"), user);
    if (project.role !== "owner" && project.role !== "admin") {
      throw new ApiError(403, "FORBIDDEN", "Only team owners and admins can view IP addresses");
    }
    const { rows: samples } = await pool.query<ConnectionIpSample>(
      `select id::text as id, host(ip) as ip, wallet, outcome, device, country, created_at as "reportedAt"
       from project_connection_ips
       where project_id = $1 and created_at >= now() - make_interval(days => $2)
       order by created_at desc, project_connection_ips.id desc limit 50`,
      [project.id, IP_RETENTION_DAYS],
    );
    reply.header("cache-control", "no-store");
    return { samples };
  });

  app.get("/internal/projects/:id/logs", async (request, reply) => {
    const user = await userId(request);
    const project = await requireProject(pool, param(request, "id"), user);
    const { rows: reports } = await pool.query<SdkLogReport>(
      `select id::text as id, source, origin, entries, created_at as "reportedAt"
       from project_sdk_logs
       where project_id = $1 and created_at >= now() - make_interval(days => $2)
       order by project_sdk_logs.id desc limit 50`,
      [project.id, LOG_RETENTION_DAYS],
    );
    reply.header("cache-control", "no-store");
    return { reports };
  });

  app.post("/internal/projects/:id/logs", async (request, reply) => {
    const { project } = await managedByPerson(request);
    if (project.status !== "active")
      throw new ApiError(403, "PROJECT_DISABLED", "This project is disabled");
    const body = sdkLogs.safeParse(request.body);
    if (!body.success) throw new ApiError(400, "INVALID_REQUEST", "Invalid SDK log report");
    const saved = await saveSdkLogs(pool, project.id, "dashboard", null, body.data.entries);
    return reply.status(201).send(saved);
  });

  shared.get("/projects/:id/transport-config/diagnostics", async (request) => {
    const { project } = await readable(request);
    const { rows } = await pool.query(
      `select origin, outcome, source, config_revision as "configRevision",
       created_at as "reportedAt" from project_diagnostics
       where project_id = $1 order by id desc`,
      [project.id],
    );
    return { diagnostics: rows };
  });

  shared.put("/projects/:id/transport-config", async (request) => {
    const { user, project } = await managed(request);
    const body = parse(updateTransport, request.body);
    // Another ID would send the app's wallet traffic through someone else's relay project.
    const id = body.walletConnectProjectId;
    if (
      byKey(user) &&
      id &&
      id !== (await readTransportConfig(pool, project.id)).walletConnectProjectId
    ) {
      throw idNeedsPerson();
    }
    return transaction(pool, async (db) => {
      const values = [project.id, body.enabled, body.walletConnectProjectId ?? null, user];
      // An omitted ID keeps the saved one; removing it is a separate request.
      const written = body.revision
        ? await db.query(
            `update project_transport_configs set walletconnect_enabled = $2,
             walletconnect_project_id = coalesce($3, walletconnect_project_id),
             updated_by = $4, updated_at = now(), revision = revision + 1
             where project_id = $1 and revision = $5`,
            [...values, body.revision],
          )
        : await db.query(
            `insert into project_transport_configs
             (project_id, walletconnect_enabled, walletconnect_project_id, updated_by)
             values ($1, $2, $3, $4) on conflict (project_id) do nothing`,
            values,
          );
      if (!written.rowCount) {
        throw new ApiError(409, "CONFLICT", "The settings changed. Reload and try again.");
      }
      await bumpConfig(db, project.id);
      await audit(db, project.organization_id, project.id, user, "transport.updated");
      return readTransportConfig(db, project.id);
    });
  });

  shared.delete("/projects/:id/transport-config/walletconnect-id", async (request) => {
    const { user, project } = await managed(request);
    if (byKey(user)) throw idNeedsPerson();
    return transaction(pool, async (db) => {
      const removed = await db.query(
        `update project_transport_configs set walletconnect_project_id = null,
         updated_by = $2, updated_at = now(), revision = revision + 1
         where project_id = $1 and walletconnect_project_id is not null`,
        [project.id, user],
      );
      if (removed.rowCount) {
        await bumpConfig(db, project.id);
        await audit(db, project.organization_id, project.id, user, "transport.id_removed");
      }
      return readTransportConfig(db, project.id);
    });
  });

  /** Adding an existing origin issues a fresh challenge, since only its hash is stored. */
  shared.post("/projects/:id/domains", async (request, reply) => {
    const { user, project } = await managed(request);
    const body = parse(z.strictObject({ origin: z.string().max(300) }), request.body);
    const origin = canonicalOrigin(body.origin, project.environment);
    // canonicalOrigin only lets localhost through for development projects.
    const local = isLocalhost(new URL(origin).hostname);
    const challenge = createChallenge();

    const domain = await transaction(pool, async (db) => {
      const { rows } = await db.query<{ id: string; status: string }>(
        `insert into project_domains (project_id, origin, status, verified_at)
         values ($1, $2, $3, $4)
         on conflict (project_id, origin) do update set
           status = case when project_domains.status = 'verified' then 'verified' else excluded.status end,
           verified_at = coalesce(project_domains.verified_at, excluded.verified_at)
         returning id, status`,
        [project.id, origin, local ? "verified" : "pending", local ? new Date() : null],
      );
      const domain = rows[0]!;
      if (domain.status === "pending") {
        await db.query(
          `insert into domain_challenges (domain_id, token_hash, expires_at) values ($1, $2, $3)
           on conflict (domain_id) do update set
             token_hash = excluded.token_hash, expires_at = excluded.expires_at, consumed_at = null`,
          [domain.id, challenge.hash, challenge.expiresAt],
        );
      }
      await bumpConfig(db, project.id);
      await audit(db, project.organization_id, project.id, user, "domain.added");
      return domain;
    });

    return reply.status(201).send({
      id: domain.id,
      origin,
      status: domain.status,
      challenge:
        domain.status === "pending"
          ? {
              type: "TXT",
              name: recordName(origin),
              value: challenge.value,
              expiresAt: challenge.expiresAt,
            }
          : null,
    });
  });

  shared.post("/projects/:id/domains/:domainId/verify", async (request) => {
    const { user, project } = await managed(request);
    const domainId = param(request, "domainId");
    const { rows } = await pool.query<{
      origin: string;
      status: string;
      token_hash: string | null;
      expires_at: Date | null;
      consumed_at: Date | null;
    }>(
      `select d.origin, d.status, c.token_hash, c.expires_at, c.consumed_at
       from project_domains d left join domain_challenges c on c.domain_id = d.id
       where d.id = $1 and d.project_id = $2`,
      [domainId, project.id],
    );
    const domain = rows[0];
    if (!domain || domain.status === "revoked") throw new ApiError(404, "NOT_FOUND", "Not found");
    if (domain.status === "verified") return { status: "verified" };

    const failed = (message: string) => new ApiError(422, "VERIFICATION_FAILED", message);
    if (!domain.token_hash || domain.consumed_at || domain.expires_at! <= new Date()) {
      throw failed("The challenge has expired. Add the domain again for a new one.");
    }
    const records = await deps.resolveTxt(recordName(domain.origin)).catch(() => []);
    // A long TXT value arrives split into chunks.
    if (!records.some((chunks) => hashToken(chunks.join("")) === domain.token_hash)) {
      throw failed("TXT record not found yet. DNS changes can take a few minutes.");
    }

    await transaction(pool, async (db) => {
      const consumed = await db.query(
        `update domain_challenges set consumed_at = now()
         where domain_id = $1 and token_hash = $2 and consumed_at is null`,
        [domainId, domain.token_hash],
      );
      if (!consumed.rowCount) throw failed("The challenge was already used or replaced.");
      const verified = await db.query(
        "update project_domains set status = 'verified', verified_at = now() where id = $1 and status <> 'revoked'",
        [domainId],
      );
      if (!verified.rowCount) throw failed("The domain was removed.");
      await bumpConfig(db, project.id);
      await audit(db, project.organization_id, project.id, user, "domain.verified");
    });
    return { status: "verified" };
  });

  shared.delete("/projects/:id/domains/:domainId", async (request, reply) => {
    const { user, project } = await managed(request);
    const domainId = param(request, "domainId");
    await transaction(pool, async (db) => {
      const revoked = await db.query(
        "update project_domains set status = 'revoked', verified_at = null where id = $1 and project_id = $2",
        [domainId, project.id],
      );
      if (!revoked.rowCount) throw new ApiError(404, "NOT_FOUND", "Not found");
      await db.query("delete from domain_challenges where domain_id = $1", [domainId]);
      await bumpConfig(db, project.id);
      await audit(db, project.organization_id, project.id, user, "domain.revoked");
    });
    return reply.status(204).send();
  });
}
