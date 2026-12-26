import { randomUUID } from "node:crypto";
import { fetchProjectConfig } from "@brim/sdk";
import { Redis } from "ioredis";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { buildApp } from "../src/app.js";
import { createAuth } from "../src/auth.js";
import { createPool, migrate } from "../src/db.js";
import { deviceFromHeaders, pruneConnectionDetails } from "../src/insights.js";
import { slidingWindow } from "../src/limits.js";

const base = process.env.TEST_DATABASE_URL ?? "postgres://postgres:dev@127.0.0.1:55432";
const redisUrl = process.env.TEST_REDIS_URL ?? "redis://127.0.0.1:56379";
const database = `rike_test_${randomUUID().replaceAll("-", "")}`;
const DASHBOARD = "http://dashboard.test";
const dns = new Map<string, string[][]>();
const SECRET = "test-internal-secret-".repeat(2);
// What the dashboard's server adds to everything it forwards.
const PROXY = { "x-brim-dashboard": SECRET };

let pool: pg.Pool;
let redis: Redis;
let app: Awaited<ReturnType<typeof buildApp>>;

async function admin(sql: string) {
  const client = new pg.Client({ connectionString: `${base}/postgres` });
  await client.connect();
  await client.query(sql);
  await client.end();
}

/** The latest code "emailed" to each address. */
const codes = new Map<string, string>();
const testAuth = () =>
  createAuth({
    pool,
    secret: "test-secret-".repeat(4),
    dashboardOrigin: DASHBOARD,
    sendCode: async (email, code) => void codes.set(email, code),
    google: { clientId: "test-client", clientSecret: "test-client-secret" },
  });

/** Signs up, then proves the address with the emailed code, which also signs in. */
async function signUp(email = `${randomUUID()}@example.com`, remoteAddress?: string) {
  const password = "correct-horse-battery";
  const post = (url: string, payload: object) =>
    app.inject({
      method: "POST",
      url,
      remoteAddress,
      headers: { ...PROXY, origin: DASHBOARD },
      payload,
    });
  const created = await post("/api/auth/sign-up/email", { name: "Test", email, password });
  expect(created.statusCode).toBe(200);
  expect(created.cookies).toEqual([]);
  const otp = codes.get(email);
  const verified = await post("/api/auth/email-otp/verify-email", { email, otp, password });
  expect(verified.statusCode).toBe(200);
  return {
    id: verified.json().user.id as string,
    cookie: verified.cookies.map((c) => `${c.name}=${c.value}`).join("; "),
  };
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
    auth: testAuth(),
    dashboardOrigin: DASHBOARD,
    internalSecret: SECRET,
    resolveTxt: async (name) => dns.get(name) ?? [],
    publicRateLimit: 80,
    rateLimitNamespace: `${database}:`,
    connectionInsights: {
      retainIpAddresses: true,
      countryForIp: (ip) => (ip === "198.51.100.12" ? "NG" : undefined),
    },
  });
});

afterAll(async () => {
  await app?.close();
  redis?.disconnect();
  await pool?.end();
  await admin(`drop database if exists ${database} with (force)`);
});

type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

let testSignup = 0;

async function user() {
  const { id, cookie } = await signUp(undefined, `2001:db8::${(++testSignup).toString(16)}`);
  const call = (method: Method, url: string, payload?: object, origin = DASHBOARD) =>
    app.inject({
      method,
      url,
      headers: { ...PROXY, cookie, origin },
      ...(payload ? { payload } : {}),
    });
  return { id, call };
}

async function tenant(environment = "development") {
  const owner = await user();
  const org = (await owner.call("POST", "/internal/organizations", { name: "Acme" })).json();
  const project = (
    await owner.call("POST", `/internal/organizations/${org.id}/projects`, {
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
    expect(project.publicId).toMatch(/^brim_proj_[\w-]{32}$/);
  });

  it("signs nobody in until the emailed code is entered", async () => {
    const email = `${randomUUID()}@example.com`;
    const send = (url: string, payload: object) =>
      app.inject({
        method: "POST",
        url: `/api/auth/${url}`,
        headers: { ...PROXY, origin: DASHBOARD },
        payload,
      });
    const theirs = "a-strangers-password";
    const mine = "correct-horse-battery";
    await send("sign-up/email", { name: "T", email, password: theirs });
    const early = await send("sign-in/email", { email, password: theirs });
    expect(early.statusCode).toBe(403);
    expect(early.json().code).toBe("EMAIL_NOT_VERIFIED");
    // The owner signs up over it: a new code goes out, and their password replaces the other.
    codes.delete(email);
    await send("sign-up/email", { name: "T", email, password: mine });
    const otp = codes.get(email)!;
    expect(otp).toMatch(/^\d{6}$/);
    const wrong = otp === "000000" ? "111111" : "000000";
    expect(
      (await send("email-otp/verify-email", { email, otp: wrong, password: mine })).statusCode,
    ).toBe(400);
    expect(
      (await send("email-otp/verify-email", { email, otp, password: theirs })).statusCode,
    ).toBe(400);
    expect((await send("email-otp/verify-email", { email, otp })).statusCode).toBe(400);
    expect((await send("email-otp/verify-email", { email, otp, password: mine })).statusCode).toBe(
      200,
    );
    expect((await send("sign-in/email", { email, password: mine })).statusCode).toBe(200);
    expect((await send("sign-in/email", { email, password: theirs })).statusCode).toBe(401);
    // A code never signs anyone in by itself, so none is sent for that.
    codes.delete(email);
    await send("email-otp/send-verification-otp", { email, type: "sign-in" });
    expect(codes.has(email)).toBe(false);
  });

  it("sets a new password with an emailed code and signs out old sessions", async () => {
    const email = `${randomUUID()}@example.com`;
    const { cookie } = await signUp(email, "2001:db8:1::1");
    const send = (url: string, payload: object) =>
      app.inject({
        method: "POST",
        url: `/api/auth/${url}`,
        remoteAddress: "2001:db8:1::2",
        headers: { ...PROXY, origin: DASHBOARD },
        payload,
      });
    const password = "a-brand-new-password";

    const unknown = `${randomUUID()}@example.com`;
    const asked = await send("email-otp/request-password-reset", { email: unknown });
    expect(asked.statusCode).toBe(200);
    expect(codes.has(unknown)).toBe(false);

    await send("email-otp/request-password-reset", { email });
    const reset = await send("email-otp/reset-password", {
      email,
      otp: codes.get(email),
      password,
    });
    expect(reset.statusCode).toBe(200);

    const session = await app.inject({
      method: "GET",
      url: "/api/auth/get-session",
      headers: { ...PROXY, cookie },
    });
    expect(session.json()).toBeNull();
    expect((await send("sign-in/email", { email, password })).statusCode).toBe(200);
    expect((await send("sign-in/email-otp", { email, otp: "000000" })).statusCode).toBe(404);
  });

  it("requires sign-in and a trusted origin for writes", async () => {
    const anonymous = await app.inject({
      method: "GET",
      url: "/internal/organizations",
      headers: { ...PROXY, origin: DASHBOARD },
    });
    expect(anonymous.statusCode).toBe(401);
    const { owner } = await tenant();
    const forged = await owner.call(
      "POST",
      "/internal/organizations",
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
      await victim.owner.call("POST", `/internal/projects/${id}/domains`, {
        origin: "http://localhost:5173",
      })
    ).json();
    const attempts: [Method, string, object?][] = [
      ["GET", `/internal/organizations/${victim.org.id}/projects`],
      [
        "POST",
        `/internal/organizations/${victim.org.id}/projects`,
        { name: "x", environment: "development", networks: ["testnet"] },
      ],
      ["GET", `/internal/projects/${id}`],
      ["PATCH", `/internal/projects/${id}`, { name: "stolen" }],
      ["POST", `/internal/projects/${id}/disable`],
      ["POST", `/internal/projects/${id}/domains`, { origin: "https://evil.example.com" }],
      ["POST", `/internal/projects/${id}/domains/${domain.id}/verify`],
      ["DELETE", `/internal/projects/${id}/domains/${domain.id}`],
      ["GET", `/internal/projects/${id}/transport-config`],
      ["PUT", `/internal/projects/${id}/transport-config`, { enabled: false, revision: 0 }],
      ["DELETE", `/internal/projects/${id}/transport-config/walletconnect-id`],
      ["GET", `/internal/projects/${id}/activity`],
      ["GET", `/internal/projects/${id}/keys`],
      ["POST", `/internal/projects/${id}/keys`, { name: "x" }],
      // Own project, another tenant's domain id.
      ["DELETE", `/internal/projects/${attacker.project.id}/domains/${domain.id}`],
      ["POST", `/internal/projects/${attacker.project.id}/domains/${domain.id}/verify`],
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
      expect((await member.call("GET", `/internal/projects/${project.id}`)).statusCode).toBe(200);
      expect(
        (await member.call("POST", `/internal/projects/${project.id}/disable`)).statusCode,
      ).toBe(403);
    }
  });
});

describe("secret keys and activity", () => {
  const withKey = (secret: string, method: Method, url: string, payload?: object) =>
    app.inject({
      method,
      url,
      headers: { authorization: `Bearer ${secret}` },
      ...(payload ? { payload } : {}),
    });

  async function keyed() {
    const made = await tenant();
    const url = `/internal/projects/${made.project.id}`;
    const response = await made.owner.call("POST", `${url}/keys`, { name: "CI" });
    expect(response.statusCode).toBe(201);
    const merchant = `/v1/projects/${made.project.id}`;
    return {
      ...made,
      url,
      merchant,
      key: response.json() as { id: string; secret: string; hint: string },
    };
  }

  it("shows a secret once and stores only its hash", async () => {
    const { owner, url, key } = await keyed();
    expect(key.secret).toMatch(/^brim_sk_[\w-]{43}$/);
    const listed = await owner.call("GET", `${url}/keys`);
    expect(listed.json().keys).toMatchObject([{ id: key.id, name: "CI", lastUsedAt: null }]);
    expect(listed.body).not.toContain(key.secret);
    const stored = await pool.query("select * from project_api_keys where id = $1", [key.id]);
    expect(JSON.stringify(stored.rows)).not.toContain(key.secret);
  });

  it("lets a server manage its own project without a cookie or origin", async () => {
    const { owner, url, merchant, key } = await keyed();
    expect((await withKey(key.secret, "GET", merchant)).statusCode).toBe(200);
    const added = await withKey(key.secret, "POST", `${merchant}/domains`, {
      origin: "http://localhost:5173",
    });
    expect(added.statusCode).toBe(201);
    expect((await owner.call("GET", `${url}/keys`)).json().keys[0].lastUsedAt).not.toBeNull();
    expect((await owner.call("GET", `${url}/activity`)).json().activity).toMatchObject([
      { action: "domain.added", actorType: "key", actor: "CI" },
      { action: "key.created", actorType: "person" },
      { action: "project.created", actorType: "person" },
    ]);
  });

  it("keeps a key inside its project and away from keys, disabling and organizations", async () => {
    const { org, url, merchant, key } = await keyed();
    const other = await tenant();
    const attempts: [Method, string, number, object?][] = [
      ["GET", `/v1/projects/${other.project.id}`, 404],
      ["PATCH", `/v1/projects/${other.project.id}`, 404, { name: "stolen" }],
      // What only a person may do has no merchant route at all.
      ["GET", `${merchant}/keys`, 404],
      ["POST", `${merchant}/keys`, 404, { name: "another" }],
      ["DELETE", `${merchant}/keys/${key.id}`, 404],
      ["POST", `${merchant}/disable`, 404],
      ["GET", "/v1/organizations", 404],
      // And the dashboard's routes are not for programs holding keys.
      ["GET", url, 403],
      ["GET", `${url}/keys`, 403],
      ["GET", "/internal/organizations", 403],
      ["GET", `/internal/organizations/${org.id}/projects`, 403],
    ];
    for (const [method, path, status, body] of attempts) {
      const response = await withKey(key.secret, method, path, body);
      expect(response.statusCode, `${method} ${path}`).toBe(status);
    }
  });

  it("takes only a live key on the merchant API, even beside a valid session", async () => {
    const { owner, url, merchant, key } = await keyed();
    expect((await owner.call("DELETE", `${url}/keys/${key.id}`)).statusCode).toBe(204);
    expect((await withKey(key.secret, "GET", merchant)).statusCode).toBe(401);
    expect((await withKey("brim_sk_guess", "GET", merchant)).statusCode).toBe(401);
    const { cookie } = await signUp();
    const both = await app.inject({
      method: "GET",
      url: merchant,
      headers: { ...PROXY, cookie, authorization: `Bearer ${key.secret}` },
    });
    expect(both.statusCode).toBe(401);
    expect((await owner.call("GET", merchant)).statusCode).toBe(401);
    expect((await owner.call("GET", `${url}/keys`)).json().keys).toEqual([]);
  });

  it("limits how many keys are active, and who can create them", async () => {
    const { owner, org, project, url } = await keyed();
    const create = () => owner.call("POST", `${url}/keys`, { name: "more" });
    const rest = await Promise.all(Array.from({ length: 12 }, create));
    expect(rest.filter((r) => r.statusCode === 201)).toHaveLength(9);
    expect(rest.filter((r) => r.statusCode === 409)).toHaveLength(3);
    const viewer = await user();
    await pool.query(
      "insert into memberships (organization_id, user_id, role) values ($1, $2, 'viewer')",
      [org.id, viewer.id],
    );
    const made = await viewer.call("POST", `/internal/projects/${project.id}/keys`, { name: "x" });
    expect(made.statusCode).toBe(403);
  });
});

describe("domains, SDK config, dashboard and analytics", () => {
  it("answers any site until one is verified, and then only verified ones", async () => {
    const { owner, project } = await tenant("production");
    const origin = "https://app.example.com";
    const added = (
      await owner.call("POST", `/internal/projects/${project.id}/domains`, { origin })
    ).json();
    const verify = () =>
      owner.call("POST", `/internal/projects/${project.id}/domains/${added.id}/verify`);

    // Nothing is verified yet, so adding a site locks nobody out.
    expect((await config(project.publicId, "https://anywhere.example.org")).statusCode).toBe(200);
    expect((await config(project.publicId)).statusCode).toBe(403);

    dns.set(added.challenge.name, [["brim-verification=wrong"]]);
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

    // Removing the last verified site opens the project to any site again.
    await owner.call("DELETE", `/internal/projects/${project.id}/domains/${added.id}`);
    expect((await config(project.publicId, "https://app.example.com.evil.test")).statusCode).toBe(
      200,
    );
  });

  it("refuses an expired challenge", async () => {
    const { owner, project } = await tenant("production");
    const added = (
      await owner.call("POST", `/internal/projects/${project.id}/domains`, {
        origin: "https://late.example.com",
      })
    ).json();
    await pool.query("update domain_challenges set expires_at = now() where domain_id = $1", [
      added.id,
    ]);
    dns.set(added.challenge.name, [[added.challenge.value]]);
    const response = await owner.call(
      "POST",
      `/internal/projects/${project.id}/domains/${added.id}/verify`,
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
    const response = await owner.call("POST", `/internal/projects/${project.id}/domains`, {
      origin,
    });
    expect(response.statusCode).toBe(400);
  });

  it("keeps the dashboard's routes to the dashboard's own pages", async () => {
    const { owner } = await tenant();
    const signedIn = await owner.call("GET", "/internal/organizations");
    expect(signedIn.statusCode).toBe(200);
    const read = async (headers: Record<string, string>) =>
      (
        await app.inject({
          method: "GET",
          url: "/internal/organizations",
          headers: { ...PROXY, ...headers },
        })
      ).statusCode;
    expect(await read({ origin: "https://evil.test" })).toBe(403);
    expect(await read({})).toBe(403);
    expect(await read({ "sec-fetch-site": "cross-site" })).toBe(403);
    // Past the browser check, a session is still needed.
    expect(await read({ "sec-fetch-site": "same-origin" })).toBe(401);
    expect(await read({ origin: DASHBOARD })).toBe(401);
  });

  it("answers the dashboard's routes and sign-in only for the dashboard's server", async () => {
    const { owner } = await tenant();
    expect((await owner.call("GET", "/internal/organizations")).statusCode).toBe(200);
    for (const sent of [{}, { "x-brim-dashboard": "guess" }]) {
      for (const url of ["/internal/organizations", "/api/auth/get-session"]) {
        const headers = { ...sent, origin: DASHBOARD };
        expect((await app.inject({ method: "GET", url, headers })).statusCode, url).toBe(403);
      }
    }
    // The merchant API and the SDK need no such secret.
    expect((await app.inject({ method: "GET", url: "/v1/status" })).statusCode).toBe(200);
  });

  it("does not let a secret key change the WalletConnect ID", async () => {
    const { owner, project } = await tenant();
    const own = `/internal/projects/${project.id}/transport-config`;
    const merchant = `/v1/projects/${project.id}/transport-config`;
    const mine = "a".repeat(32);
    await owner.call("PUT", own, { enabled: true, walletConnectProjectId: mine, revision: 0 });
    const { secret } = (
      await owner.call("POST", `/internal/projects/${project.id}/keys`, { name: "ci" })
    ).json();
    const call = (method: Method, url: string, payload?: object) =>
      app.inject({
        method,
        url,
        headers: { authorization: `Bearer ${secret}` },
        ...(payload ? { payload } : {}),
      });

    const swapped = await call("PUT", merchant, {
      enabled: true,
      walletConnectProjectId: "b".repeat(32),
      revision: 1,
    });
    expect(swapped.statusCode).toBe(403);
    expect((await call("DELETE", `${merchant}/walletconnect-id`)).statusCode).toBe(403);
    const toggled = await call("PUT", merchant, {
      enabled: false,
      walletConnectProjectId: mine,
      revision: 1,
    });
    expect(toggled.json()).toMatchObject({ enabled: false, walletConnectProjectId: mine });
  });

  it("limits how many reports one address adds to a project", async () => {
    const { project } = await tenant();
    const send = () =>
      app.inject({
        method: "POST",
        url: `/v1/sdk/projects/${project.publicId}/logs`,
        remoteAddress: "2001:db8:2::1",
        headers: { origin: "https://anywhere.example" },
        payload: {
          entries: [
            { at: new Date().toISOString(), wallet: "lobstr", level: "info", code: "CONNECTED" },
          ],
        },
      });
    for (let i = 0; i < 10; i++) expect((await send()).statusCode).toBe(201);
    expect((await send()).statusCode).toBe(429);
  });

  it("limits each secret key and each signed-in person", async () => {
    const { owner, project } = await tenant();
    const base = `/internal/projects/${project.id}`;
    const secret = (await owner.call("POST", `${base}/keys`, { name: "CI" })).json().secret;
    const limited = await buildApp({
      pool,
      redis,
      auth: testAuth(),
      dashboardOrigin: DASHBOARD,
      internalSecret: SECRET,
      rateLimitNamespace: `${database}:limits:`,
      keyRateLimit: 3,
    });
    const codes: number[] = [];
    for (let i = 0; i < 5; i++) {
      const response = await limited.inject({
        method: "GET",
        url: `/v1/projects/${project.id}`,
        headers: { authorization: `Bearer ${secret}` },
      });
      codes.push(response.statusCode);
    }
    expect(codes).toEqual([200, 200, 200, 429, 429]);
    await limited.close();
  });

  it("works through the SDK, then stops when the project is disabled", async () => {
    const { owner, project } = await tenant();
    const origin = "http://localhost:5173";
    await owner.call("POST", `/internal/projects/${project.id}/domains`, { origin });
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
    await owner.call("POST", `/internal/projects/${project.id}/disable`);
    await expect(load()).rejects.toMatchObject({ code: "PROJECT_DISABLED" });
  });

  it("serves a saved WalletConnect ID only while the transport is on", async () => {
    const { owner, project } = await tenant();
    const origin = "http://localhost:5173";
    await owner.call("POST", `/internal/projects/${project.id}/domains`, { origin });
    const url = `/internal/projects/${project.id}/transport-config`;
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
    const { owner, org, project } = await tenant();
    const origin = "http://localhost:5173";
    await owner.call("POST", `/internal/projects/${project.id}/domains`, { origin });
    const url = `/v1/sdk/projects/${project.publicId}/diagnostics`;
    const report = { outcome: "origin_denied", source: "inline_customer", configRevision: 2 };
    const send = (from: string, payload: object = report) =>
      app.inject({ method: "POST", url, headers: { origin: from }, payload });

    const preflight = await app.inject({ method: "OPTIONS", url, headers: { origin } });
    expect(preflight.headers["access-control-allow-origin"]).toBe(origin);
    expect((await send("https://evil.example.com")).statusCode).toBe(403);
    expect((await send(origin, { ...report, pairingUri: "wc:secret" })).statusCode).toBe(400);
    // From many addresses, as one alone is stopped sooner.
    for (let i = 0; i < 22; i++) {
      const sent = await app.inject({
        method: "POST",
        url,
        remoteAddress: `2001:db8:3::${i + 1}`,
        headers: { origin },
        payload: report,
      });
      expect(sent.statusCode).toBe(204);
    }

    const list = `/internal/projects/${project.id}/transport-config/diagnostics`;
    const { diagnostics } = (await owner.call("GET", list)).json();
    expect(diagnostics).toHaveLength(20);
    expect(diagnostics[0]).toMatchObject({ ...report, origin });
    // The project list says how far each project is.
    await owner.call("POST", `/internal/organizations/${org.id}/projects`, {
      name: "New",
      environment: "development",
      networks: ["testnet"],
    });
    const { projects } = (
      await owner.call("GET", `/internal/organizations/${org.id}/projects`)
    ).json();
    expect(projects).toMatchObject([
      { name: "dApp", verifiedSites: 1, lastTest: "origin_denied" },
      { name: "New", verifiedSites: 0, lastTest: null },
    ]);
    expect((await (await tenant()).owner.call("GET", list)).statusCode).toBe(404);
  });

  it("takes the visitor's country from Cloudflare when it sends one", async () => {
    const { owner, project } = await tenant();
    const origin = "http://localhost:5173";
    for (const country of ["GH", "XX", "T1"]) {
      const sent = await app.inject({
        method: "POST",
        url: `/v1/sdk/projects/${project.publicId}/connection-events`,
        headers: { origin, "cf-ipcountry": country },
        remoteAddress: "198.51.100.12",
        payload: { wallet: "varial", outcome: "connected" },
      });
      expect(sent.statusCode).toBe(204);
    }
    const analytics = await owner.call("GET", `/internal/projects/${project.id}/analytics`);
    expect(
      analytics
        .json()
        .sources.map((s: { country: string | null }) => s.country)
        .sort(),
    ).toEqual(
      // "XX" falls back to the location database; Tor has no country.
      ["GH", "NG", null],
    );
  });

  it("signs in with Google, but never into an address nobody has proven", async () => {
    const post = (url: string, payload: object, cookie = "") =>
      app.inject({
        method: "POST",
        url,
        headers: { ...PROXY, origin: DASHBOARD, cookie },
        payload,
      });
    const methods = await app.inject({ url: "/internal/sign-in-methods", headers: PROXY });
    expect(methods.json()).toEqual({ google: true });

    /** Goes to Google and back, with Google vouching for this address. */
    const viaGoogle = async (email: string) => {
      const started = await post("/api/auth/sign-in/social", {
        provider: "google",
        callbackURL: "/dashboard",
        errorCallbackURL: "/dashboard",
      });
      const url = new URL(started.json().url);
      expect(url.origin).toBe("https://accounts.google.com");
      expect(url.searchParams.get("redirect_uri")).toBe(`${DASHBOARD}/api/auth/callback/google`);
      const part = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
      const claims = { sub: `google-${email}`, email, email_verified: true, name: "Test" };
      const real = globalThis.fetch;
      const stub = vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
        const target = input instanceof Request ? input.url : String(input);
        if (!target.startsWith("https://oauth2.googleapis.com/token")) return real(input, init);
        return Response.json({
          access_token: "access",
          token_type: "Bearer",
          id_token: `${part({ alg: "RS256" })}.${part(claims)}.signature`,
        });
      });
      const back = await app.inject({
        url: `/api/auth/callback/google?code=code&state=${url.searchParams.get("state")}`,
        headers: {
          ...PROXY,
          cookie: started.cookies.map((c) => `${c.name}=${c.value}`).join("; "),
        },
      });
      stub.mockRestore();
      return {
        to: String(back.headers.location),
        signedIn: back.cookies.some((c) => c.name.endsWith("session_token") && c.value),
      };
    };

    const fresh = await viaGoogle("newcomer@example.com");
    expect(fresh).toEqual({ to: "/dashboard", signedIn: true });

    // A stranger signs up with someone's address and never proves it.
    const password = "a stranger's password";
    await post("/api/auth/sign-up/email", { name: "x", email: "owner@example.com", password });
    const refused = await viaGoogle("owner@example.com");
    expect(refused.signedIn).toBe(false);
    expect(refused.to).toContain("error=account_not_linked");
  });

  it("aggregates connection outcomes by UTC day and keeps analytics private to the project", async () => {
    const { owner, project } = await tenant();
    const origin = "http://localhost:5173";
    const base = `/internal/projects/${project.id}`;
    await owner.call("POST", `/internal/projects/${project.id}/domains`, { origin });
    const url = `/v1/sdk/projects/${project.publicId}/connection-events`;
    const send = (payload: object, from = origin) =>
      app.inject({ method: "POST", url, headers: { origin: from }, payload });
    const report = { wallet: "varial", outcome: "connected" };
    const preflight = await app.inject({ method: "OPTIONS", url, headers: { origin } });
    expect(preflight.headers["access-control-allow-origin"]).toBe(origin);
    expect((await send(report, "https://unverified.example.org")).statusCode).toBe(403);
    expect((await send({ ...report, address: "unexpected" })).statusCode).toBe(400);
    expect((await send({ ...report, wallet: "__proto__" })).statusCode).toBe(400);
    expect(
      (await Promise.all([send(report), send(report)])).map((result) => result.statusCode),
    ).toEqual([204, 204]);
    expect((await send({ wallet: "lobstr", outcome: "abandoned" })).statusCode).toBe(204);
    await pool.query(
      `insert into project_connection_counts (project_id, day, wallet, outcome)
       values ($1, (now() at time zone 'UTC')::date - 8, 'varial', 'failed')`,
      [project.id],
    );

    const analytics = `${base}/analytics`;
    const week = (await owner.call("GET", analytics)).json();
    expect(week.days).toBe(7);
    expect(week.counts).toMatchObject([
      { wallet: "lobstr", outcome: "abandoned", count: 1 },
      { ...report, count: 2 },
    ]);
    const month = (await owner.call("GET", `${analytics}?days=30`)).json();
    expect(month.counts).toHaveLength(3);
    expect(month.counts[0]).toMatchObject({ wallet: "varial", outcome: "failed", count: 1 });
    expect((await owner.call("GET", `${analytics}?days=99`)).statusCode).toBe(400);
    const outsider = await user();
    expect((await outsider.call("GET", analytics)).statusCode).toBe(404);
    expect(
      (
        await app.inject({
          method: "GET",
          url: analytics,
          headers: { ...PROXY, origin: DASHBOARD },
        })
      ).statusCode,
    ).toBe(401);
    await owner.call("POST", `${base}/disable`);
    expect((await send(report)).statusCode).toBe(403);
  });

  it("rolls up wallet outcomes across a user's teams and excludes other teams", async () => {
    const { owner, project } = await tenant();
    const other = await tenant();
    const team = (
      await owner.call("POST", "/internal/organizations", { name: "Second team" })
    ).json();
    const create = async (name: string) =>
      (
        await owner.call("POST", `/internal/organizations/${team.id}/projects`, {
          name,
          environment: "development",
          networks: ["testnet"],
        })
      ).json();
    const second = await create("Another app");
    const empty = await create("No traffic");
    await pool.query(
      `insert into project_connection_counts (project_id, day, wallet, outcome, count)
       values ($1, (now() at time zone 'UTC')::date, 'varial', 'connected', 2),
        ($2, (now() at time zone 'UTC')::date, 'varial', 'connected', 3),
        ($2, (now() at time zone 'UTC')::date - 8, 'varial', 'failed', 1),
        ($3, (now() at time zone 'UTC')::date, 'varial', 'connected', 100)`,
      [project.id, second.id, other.project.id],
    );

    const result = await owner.call("GET", "/internal/analytics");
    expect(result.statusCode).toBe(200);
    expect(result.headers["cache-control"]).toBe("no-store");
    const week = result.json();
    expect(week.counts).toMatchObject([{ wallet: "varial", outcome: "connected", count: 5 }]);
    expect(week.projects).toHaveLength(3);
    expect(week.projects).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: project.id,
          totals: { connected: 2, abandoned: 0, failed: 0 },
        }),
        expect.objectContaining({
          id: second.id,
          totals: { connected: 3, abandoned: 0, failed: 0 },
        }),
        expect.objectContaining({
          id: empty.id,
          totals: { connected: 0, abandoned: 0, failed: 0 },
        }),
      ]),
    );
    const month = (await owner.call("GET", "/internal/analytics?days=30")).json();
    expect(month.counts).toHaveLength(2);
    expect(
      month.projects.find((entry: { id: string }) => entry.id === second.id).totals.failed,
    ).toBe(1);
    expect((await (await user()).call("GET", "/internal/analytics")).json()).toMatchObject({
      projects: [],
      counts: [],
    });
    expect(
      (
        await app.inject({
          method: "GET",
          url: "/internal/analytics",
          headers: { ...PROXY, origin: DASHBOARD },
        })
      ).statusCode,
    ).toBe(401);
  });

  it.each([
    ["Mozilla/5.0 (Windows NT 10.0)", undefined, "desktop"],
    ["Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Mobile", undefined, "mobile"],
    ["Mozilla/5.0 (iPad; CPU OS 17_0) Mobile", "?1", "tablet"],
    ["Mozilla/5.0 (Linux; Android 14; Pixel 8; wv) Mobile", "?1", "webview"],
    ["", undefined, "unknown"],
  ])("classifies the browser for %s", (agent, hint, device) => {
    expect(deviceFromHeaders(agent, hint)).toBe(device);
  });

  it("keeps inferred sources aggregated and raw IPs available only to opted-in project admins", async () => {
    const { owner, org, project } = await tenant();
    const base = `/internal/projects/${project.id}`;
    const origin = "http://localhost:5173";
    await owner.call("POST", `/internal/projects/${project.id}/domains`, { origin });
    const send = (includeIpAddress?: boolean) =>
      app.inject({
        method: "POST",
        url: `/v1/sdk/projects/${project.publicId}/connection-events`,
        remoteAddress: "198.51.100.12",
        headers: {
          origin,
          "user-agent": "Mozilla/5.0 (iPhone) Mobile",
          "x-forwarded-for": "203.0.113.42",
        },
        payload: { wallet: "varial", outcome: "connected", includeIpAddress },
      });
    expect((await send()).statusCode).toBe(204);
    expect((await send(true)).statusCode).toBe(204);
    const overview = (await owner.call("GET", "/internal/analytics")).json();
    expect(overview.sources).toEqual([{ device: "mobile", country: "NG", count: 2 }]);
    expect(JSON.stringify(overview)).not.toContain("198.51.100.12");
    const detailsPath = `${base}/analytics/ip-addresses`;
    const details = await owner.call("GET", detailsPath);
    expect(details.json().samples).toMatchObject([
      { ip: "198.51.100.12", device: "mobile", country: "NG" },
    ]);
    expect(details.headers["cache-control"]).toBe("no-store");
    const viewer = await user();
    await pool.query(
      "insert into memberships (organization_id, user_id, role) values ($1, $2, 'viewer')",
      [org.id, viewer.id],
    );
    expect((await viewer.call("GET", detailsPath)).statusCode).toBe(403);
    expect((await (await user()).call("GET", detailsPath)).statusCode).toBe(404);
    await pool.query(
      "update project_connection_ips set created_at = now() - interval '8 days' where project_id = $1",
      [project.id],
    );
    expect((await owner.call("GET", detailsPath)).json().samples).toEqual([]);
    await pruneConnectionDetails(pool);
    expect(
      (await pool.query("select 1 from project_connection_ips where project_id = $1", [project.id]))
        .rowCount,
    ).toBe(0);
  });

  it("accepts structured SDK and dashboard reports and keeps them within the project", async () => {
    const { owner, project } = await tenant();
    const origin = "http://localhost:5173";
    await owner.call("POST", `/internal/projects/${project.id}/domains`, { origin });
    const base = `/internal/projects/${project.id}`;
    const dashboard = `${base}/logs`;
    const url = `/v1/sdk/projects/${project.publicId}/logs`;
    const entry = {
      at: new Date().toISOString(),
      wallet: "varial",
      level: "warn",
      code: "USER_CANCELED",
    };
    const send = (from: string, entries = [entry]) =>
      app.inject({
        method: "POST",
        url,
        headers: { origin: from },
        payload: { entries },
      });
    expect((await send("https://unverified.example")).statusCode).toBe(403);
    const entryWithMessage = { ...entry, message: "raw wallet output" };
    expect((await send(origin, [entryWithMessage])).statusCode).toBe(400);
    expect((await send(origin)).statusCode).toBe(201);
    expect((await owner.call("POST", dashboard, { entries: [entry] })).statusCode).toBe(201);
    expect((await owner.call("GET", dashboard)).json().reports).toMatchObject([
      { source: "dashboard", origin: null, entries: [entry] },
      { source: "sdk", origin, entries: [entry] },
    ]);
    expect((await (await user()).call("GET", dashboard)).statusCode).toBe(404);
    expect((await app.inject({ method: "GET", url })).statusCode).toBe(404);
  });

  it("limits sign-in attempts, without counting reads of the session", async () => {
    const own = await buildApp({
      pool,
      redis,
      auth: testAuth(),
      dashboardOrigin: DASHBOARD,
      internalSecret: SECRET,
      rateLimitNamespace: `${database}:auth:`,
    });
    const send = async (method: Method, url: string, payload?: object) =>
      (await own.inject({ method, url, headers: { ...PROXY, origin: DASHBOARD }, payload }))
        .statusCode;
    for (let i = 0; i < 40; i++) expect(await send("GET", "/api/auth/get-session")).toBe(200);
    // No password in the body: refused before any slow hashing, and still counted.
    for (let i = 0; i < 30; i++)
      expect(await send("POST", "/api/auth/sign-in/email", {})).toBe(400);
    expect(await send("POST", "/api/auth/sign-in/email", {})).toBe(429);
    expect(await send("GET", "/api/auth/get-session")).toBe(200);
    await own.close();
  });

  it("does not free the whole limit when the minute turns over", async () => {
    const window = 2_000;
    const limit = slidingWindow(redis, `${database}:sliding-test:`, window);
    // Waits for the given point in the next window, by the clock Redis uses.
    const until = async (point: number) => {
      const [seconds, micros] = await redis.time();
      const elapsed = (Number(seconds) * 1000 + Number(micros) / 1000) % window;
      await new Promise((done) => setTimeout(done, window - elapsed + point * window));
    };
    const take = async (times: number) => {
      let allowed = 0;
      for (let i = 0; i < times; i++) {
        await limit("a", 10).then(
          () => allowed++,
          (error: { status: number; retryAfter: number }) => {
            expect(error.status).toBe(429);
            expect(error.retryAfter).toBeGreaterThan(0);
          },
        );
      }
      return allowed;
    };

    await until(0.7);
    expect(await take(15)).toBe(10);
    // A fixed window would allow ten more here.
    await until(0.02);
    expect(await take(10)).toBe(0);
    // Half way on, about half of the last window has faded.
    await new Promise((done) => setTimeout(done, window * 0.5));
    const later = await take(10);
    expect(later).toBeGreaterThanOrEqual(4);
    expect(later).toBeLessThanOrEqual(7);
  }, 15_000);

  it("rate limits public config", async () => {
    let last = 0;
    for (let i = 0; i < 100; i++)
      last = (await config("brim_proj_unknown", "https://a.test")).statusCode;
    expect(last).toBe(429);
  });
});
