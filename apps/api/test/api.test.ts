import { randomUUID } from "node:crypto";
import { fetchProjectConfig } from "@3rike-connect/sdk";
import { Redis } from "ioredis";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildApp } from "../src/app.js";
import { createAuth } from "../src/auth.js";
import { createPool, migrate } from "../src/db.js";

const base = process.env.TEST_DATABASE_URL ?? "postgres://postgres:dev@127.0.0.1:55432";
const redisUrl = process.env.TEST_REDIS_URL ?? "redis://127.0.0.1:56379";
const database = `rike_test_${randomUUID().replaceAll("-", "")}`;
const DASHBOARD = "http://dashboard.test";
const dns = new Map<string, string[][]>();

let pool: pg.Pool;
let redis: Redis;
let app: Awaited<ReturnType<typeof buildApp>>;

async function admin(sql: string) {
  const client = new pg.Client({ connectionString: `${base}/postgres` });
  await client.connect();
  await client.query(sql);
  await client.end();
}

beforeAll(async () => {
  await admin(`create database ${database}`);
  pool = createPool(`${base}/${database}`);
  await migrate(pool);
  await migrate(pool); // Re-running must be a no-op.
  redis = new Redis(redisUrl);
  app = await buildApp({
    pool,
    redis,
    auth: createAuth({ pool, secret: "test-secret-".repeat(4), dashboardOrigin: DASHBOARD }),
    dashboardOrigin: DASHBOARD,
    resolveTxt: async (name) => dns.get(name) ?? [],
    publicRateLimit: 80,
    rateLimitNamespace: `${database}:`,
  });
});

afterAll(async () => {
  await app?.close();
  redis?.disconnect();
  await pool?.end();
  await admin(`drop database if exists ${database} with (force)`);
});

type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

async function user() {
  const response = await app.inject({
    method: "POST",
    url: "/api/auth/sign-up/email",
    headers: { origin: DASHBOARD },
    payload: {
      name: "Test",
      email: `${randomUUID()}@example.com`,
      password: "correct-horse-battery",
    },
  });
  expect(response.statusCode).toBe(200);
  const cookie = response.cookies.map((c) => `${c.name}=${c.value}`).join("; ");
  const call = (method: Method, url: string, payload?: object, origin = DASHBOARD) =>
    app.inject({ method, url, headers: { cookie, origin }, ...(payload ? { payload } : {}) });
  return { id: response.json().user.id as string, call };
}

async function tenant(environment = "development") {
  const owner = await user();
  const org = (await owner.call("POST", "/v1/organizations", { name: "Acme" })).json();
  const project = (
    await owner.call("POST", `/v1/organizations/${org.id}/projects`, {
      name: "dApp",
      environment,
      networks: ["testnet"],
    })
  ).json();
  return { owner, org, project };
}

const config = (publicId: string, origin?: string) =>
  app.inject({
    method: "GET",
    url: `/v1/sdk/projects/${publicId}/config`,
    headers: origin ? { origin } : {},
  });

describe("projects", () => {
  it("creates a project with a publishable ID", async () => {
    const { project } = await tenant();
    expect(project.publicId).toMatch(/^3rc_proj_[\w-]{32}$/);
  });

  it("requires sign-in and a trusted origin for writes", async () => {
    const anonymous = await app.inject({ method: "GET", url: "/v1/organizations" });
    expect(anonymous.statusCode).toBe(401);
    const { owner } = await tenant();
    const forged = await owner.call(
      "POST",
      "/v1/organizations",
      { name: "x" },
      "https://evil.test",
    );
    expect(forged.statusCode).toBe(403);
  });

  it("hides every project route from other tenants", async () => {
    const victim = await tenant();
    const attacker = await tenant();
    const id = victim.project.id;
    const domain = (
      await victim.owner.call("POST", `/v1/projects/${id}/domains`, {
        origin: "http://localhost:5173",
      })
    ).json();
    const attempts: [Method, string, object?][] = [
      ["GET", `/v1/organizations/${victim.org.id}/projects`],
      [
        "POST",
        `/v1/organizations/${victim.org.id}/projects`,
        { name: "x", environment: "development", networks: ["testnet"] },
      ],
      ["GET", `/v1/projects/${id}`],
      ["PATCH", `/v1/projects/${id}`, { name: "stolen" }],
      ["POST", `/v1/projects/${id}/disable`],
      ["POST", `/v1/projects/${id}/domains`, { origin: "https://evil.example.com" }],
      ["POST", `/v1/projects/${id}/domains/${domain.id}/verify`],
      ["DELETE", `/v1/projects/${id}/domains/${domain.id}`],
      ["GET", `/v1/projects/${id}/transport-config`],
      ["PUT", `/v1/projects/${id}/transport-config`, { enabled: false, revision: 0 }],
      ["DELETE", `/v1/projects/${id}/transport-config/walletconnect-id`],
      // Own project, another tenant's domain id.
      ["DELETE", `/v1/projects/${attacker.project.id}/domains/${domain.id}`],
      ["POST", `/v1/projects/${attacker.project.id}/domains/${domain.id}/verify`],
    ];
    for (const [method, url, body] of attempts) {
      const response = await attacker.owner.call(method, url, body);
      expect(response.statusCode, `${method} ${url}`).toBe(404);
    }
    expect((await config(victim.project.publicId, "http://localhost:5173")).statusCode).toBe(200);
  });

  it("limits viewers and developers by role", async () => {
    const { org, project } = await tenant("production");
    for (const role of ["viewer", "developer"]) {
      const member = await user();
      await pool.query(
        "insert into memberships (organization_id, user_id, role) values ($1, $2, $3)",
        [org.id, member.id, role],
      );
      expect((await member.call("GET", `/v1/projects/${project.id}`)).statusCode).toBe(200);
      expect((await member.call("POST", `/v1/projects/${project.id}/disable`)).statusCode).toBe(
        403,
      );
    }
  });
});

describe("domains and SDK config", () => {
  it("serves config only after DNS ownership is proven", async () => {
    const { owner, project } = await tenant("production");
    const origin = "https://app.example.com";
    const added = (
      await owner.call("POST", `/v1/projects/${project.id}/domains`, { origin })
    ).json();
    const verify = () =>
      owner.call("POST", `/v1/projects/${project.id}/domains/${added.id}/verify`);

    const blocked = await config(project.publicId, origin);
    expect(blocked.json().error.code).toBe("ORIGIN_UNVERIFIED");

    dns.set(added.challenge.name, [["3rike-connect-verification=wrong"]]);
    expect((await verify()).json().error.code).toBe("VERIFICATION_FAILED");

    const value: string = added.challenge.value;
    dns.set(added.challenge.name, [[value.slice(0, 10), value.slice(10)]]);
    expect((await verify()).statusCode).toBe(200);
    expect((await verify()).statusCode).toBe(200);

    const allowed = await config(project.publicId, origin);
    expect(allowed.headers["access-control-allow-origin"]).toBe(origin);
    expect(allowed.json()).toMatchObject({
      app: { name: "dApp", origin },
      walletConnect: { enabled: true, customerProjectId: null, managedBinding: null },
    });
    expect((await config(project.publicId, "https://app.example.com.evil.test")).statusCode).toBe(
      403,
    );
    expect((await config(project.publicId)).statusCode).toBe(403);

    // Revoking removes access.
    await owner.call("DELETE", `/v1/projects/${project.id}/domains/${added.id}`);
    expect((await config(project.publicId, origin)).statusCode).toBe(403);
  });

  it("refuses an expired challenge", async () => {
    const { owner, project } = await tenant("production");
    const added = (
      await owner.call("POST", `/v1/projects/${project.id}/domains`, {
        origin: "https://late.example.com",
      })
    ).json();
    await pool.query("update domain_challenges set expires_at = now() where domain_id = $1", [
      added.id,
    ]);
    dns.set(added.challenge.name, [[added.challenge.value]]);
    const response = await owner.call(
      "POST",
      `/v1/projects/${project.id}/domains/${added.id}/verify`,
    );
    expect(response.statusCode).toBe(422);
  });

  it.each([
    ["production", "http://localhost:5173"],
    ["production", "http://app.example.com"],
    ["production", "https://*.example.com"],
    ["production", "https://app.example.com/path"],
    ["production", "https://192.168.0.1"],
    ["development", "ftp://localhost"],
  ])("rejects a %s origin of %s", async (environment, origin) => {
    const { owner, project } = await tenant(environment);
    const response = await owner.call("POST", `/v1/projects/${project.id}/domains`, { origin });
    expect(response.statusCode).toBe(400);
  });

  it("works through the SDK, then stops when the project is disabled", async () => {
    const { owner, project } = await tenant();
    const origin = "http://localhost:5173";
    await owner.call("POST", `/v1/projects/${project.id}/domains`, { origin });
    const load = () =>
      fetchProjectConfig({
        projectId: project.publicId,
        chains: ["stellar:testnet"],
        apiUrl: "http://api.test",
        fetch: async (input) => {
          const response = await config(new URL(String(input)).pathname.split("/")[4]!, origin);
          return new Response(response.body, { status: response.statusCode });
        },
      });
    await expect(load()).resolves.toMatchObject({ publicId: project.publicId });
    await owner.call("POST", `/v1/projects/${project.id}/disable`);
    await expect(load()).rejects.toMatchObject({ code: "PROJECT_DISABLED" });
  });

  it("serves a saved WalletConnect ID only while the transport is on", async () => {
    const { owner, project } = await tenant();
    const origin = "http://localhost:5173";
    await owner.call("POST", `/v1/projects/${project.id}/domains`, { origin });
    const url = `/v1/projects/${project.id}/transport-config`;
    const walletConnectProjectId = "a".repeat(32);
    const served = async () => (await config(project.publicId, origin)).json().walletConnect;

    for (const bad of ["", "has space", "https://relay.example.com", project.publicId]) {
      const response = await owner.call("PUT", url, {
        enabled: true,
        walletConnectProjectId: bad,
        revision: 0,
      });
      expect(response.statusCode, bad).toBe(400);
    }
    const save = { enabled: true, walletConnectProjectId, revision: 0 };
    expect((await owner.call("PUT", url, save)).json().revision).toBe(1);
    expect(await served()).toMatchObject({ customerProjectId: walletConnectProjectId });
    expect((await owner.call("PUT", url, save)).statusCode).toBe(409);
    expect((await owner.call("PUT", url, { enabled: true, revision: 7 })).statusCode).toBe(409);

    // Omitting the ID keeps it, but turning the transport off withholds it.
    await owner.call("PUT", url, { enabled: false, revision: 1 });
    expect(await served()).toEqual({
      enabled: false,
      customerProjectId: null,
      managedBinding: null,
    });
    expect((await owner.call("GET", url)).json()).toMatchObject({ walletConnectProjectId });

    const removed = await owner.call("DELETE", `${url}/walletconnect-id`);
    expect(removed.json()).toMatchObject({ walletConnectProjectId: null, revision: 3 });
  });

  it("records bounded connection test reports from verified origins only", async () => {
    const { owner, project } = await tenant();
    const origin = "http://localhost:5173";
    await owner.call("POST", `/v1/projects/${project.id}/domains`, { origin });
    const url = `/v1/sdk/projects/${project.publicId}/diagnostics`;
    const report = { outcome: "origin_denied", source: "inline_customer", configRevision: 2 };
    const send = (from: string, payload: object = report) =>
      app.inject({ method: "POST", url, headers: { origin: from }, payload });

    const preflight = await app.inject({ method: "OPTIONS", url, headers: { origin } });
    expect(preflight.headers["access-control-allow-origin"]).toBe(origin);
    expect((await send("https://evil.example.com")).statusCode).toBe(403);
    expect((await send(origin, { ...report, pairingUri: "wc:secret" })).statusCode).toBe(400);
    for (let i = 0; i < 22; i++) expect((await send(origin)).statusCode).toBe(204);

    const list = `/v1/projects/${project.id}/transport-config/diagnostics`;
    const { diagnostics } = (await owner.call("GET", list)).json();
    expect(diagnostics).toHaveLength(20);
    expect(diagnostics[0]).toMatchObject({ ...report, origin });
    expect((await (await tenant()).owner.call("GET", list)).statusCode).toBe(404);
  });

  it("rate limits public config", async () => {
    let last = 0;
    for (let i = 0; i < 100; i++)
      last = (await config("3rc_proj_unknown", "https://a.test")).statusCode;
    expect(last).toBe(429);
  });
});
