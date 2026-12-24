import { isWalletConnectProjectId } from "@3rike-connect/contracts";
import type { FastifyInstance, FastifyRequest } from "fastify";
import type pg from "pg";
import { z } from "zod";
import {
  assertCanManage,
  audit,
  requireMember,
  requireProject,
  type ProjectRow,
} from "./access.js";
import type { Auth } from "./auth.js";
import { createChallenge, createPublicId, hashToken, recordName } from "./challenge.js";
import { transaction } from "./db.js";
import { ApiError } from "./errors.js";
import { canonicalOrigin, isLocalhost } from "./origins.js";
import { readTransportConfig } from "./transport.js";

export type ResolveTxt = (name: string) => Promise<string[][]>;

type Deps = { pool: pg.Pool; auth: Auth; dashboardOrigin: string; resolveTxt: ResolveTxt };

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

export function managementRoutes(app: FastifyInstance, deps: Deps) {
  const { pool } = deps;

  async function userId(request: FastifyRequest) {
    // Cookie auth, so writes must come from the dashboard origin (CSRF).
    if (request.method !== "GET" && request.headers.origin !== deps.dashboardOrigin) {
      throw new ApiError(403, "FORBIDDEN", "Untrusted request origin");
    }
    const headers = new Headers();
    if (request.headers.cookie) headers.set("cookie", request.headers.cookie);
    const session = await deps.auth.api.getSession({ headers });
    if (!session) throw new ApiError(401, "UNAUTHENTICATED", "Sign in first");
    return session.user.id;
  }

  const param = (request: FastifyRequest, key: string) =>
    parse(uuid, (request.params as Record<string, string>)[key]);

  async function managed(request: FastifyRequest) {
    const user = await userId(request);
    const project = await requireProject(pool, param(request, "id"), user);
    assertCanManage(project.role, project.environment);
    return { user, project };
  }

  const bumpConfig = (db: pg.PoolClient, projectId: string) =>
    db.query("update projects set config_version = config_version + 1 where id = $1", [projectId]);

  app.get("/v1/organizations", async (request) => {
    const user = await userId(request);
    const { rows } = await pool.query(
      `select o.id, o.name, m.role from organizations o
       join memberships m on m.organization_id = o.id where m.user_id = $1 order by o.created_at`,
      [user],
    );
    return { organizations: rows };
  });

  app.post("/v1/organizations", async (request, reply) => {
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

  app.get("/v1/organizations/:orgId/projects", async (request) => {
    const user = await userId(request);
    const organization = param(request, "orgId");
    await requireMember(pool, organization, user);
    const { rows } = await pool.query<ProjectRow>(
      "select * from projects where organization_id = $1 order by created_at",
      [organization],
    );
    return { projects: rows.map(view) };
  });

  app.post("/v1/organizations/:orgId/projects", async (request, reply) => {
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

  app.get("/v1/projects/:id", async (request) => {
    const user = await userId(request);
    const project = await requireProject(pool, param(request, "id"), user);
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

  app.patch("/v1/projects/:id", async (request) => {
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

  app.post("/v1/projects/:id/disable", async (request) => {
    const { user, project } = await managed(request);
    await transaction(pool, async (db) => {
      await db.query("update projects set status = 'disabled' where id = $1", [project.id]);
      await bumpConfig(db, project.id);
      await audit(db, project.organization_id, project.id, user, "project.disabled");
    });
    return { status: "disabled" };
  });

  app.get("/v1/projects/:id/transport-config", async (request) => {
    const user = await userId(request);
    const project = await requireProject(pool, param(request, "id"), user);
    return readTransportConfig(pool, project.id);
  });

  app.get("/v1/projects/:id/transport-config/diagnostics", async (request) => {
    const user = await userId(request);
    const project = await requireProject(pool, param(request, "id"), user);
    const { rows } = await pool.query(
      `select origin, outcome, source, config_revision as "configRevision",
       created_at as "reportedAt" from project_diagnostics
       where project_id = $1 order by id desc`,
      [project.id],
    );
    return { diagnostics: rows };
  });

  app.put("/v1/projects/:id/transport-config", async (request) => {
    const { user, project } = await managed(request);
    const body = parse(updateTransport, request.body);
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

  app.delete("/v1/projects/:id/transport-config/walletconnect-id", async (request) => {
    const { user, project } = await managed(request);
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
  app.post("/v1/projects/:id/domains", async (request, reply) => {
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

  app.post("/v1/projects/:id/domains/:domainId/verify", async (request) => {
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

  app.delete("/v1/projects/:id/domains/:domainId", async (request, reply) => {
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
