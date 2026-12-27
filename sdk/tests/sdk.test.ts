import type { SdkConfig, WalletConnectDescriptor } from "@usebrim/contracts";
import { createBrim, resolveWalletConnect, type ConnectOptions } from "@usebrim/sdk";
import { STELLAR_TESTNET } from "@usebrim/stellar";
import { fakeSignClient, memoryStorage, testPayment } from "@usebrim/testing";
import { expect, it, vi } from "vitest";

const INLINE = "a".repeat(32);
const SAVED = "b".repeat(32);
const MANAGED = "c".repeat(32);

const policy = (patch: Partial<WalletConnectDescriptor> = {}): WalletConnectDescriptor => ({
  enabled: true,
  customerProjectId: null,
  managedBinding: null,
  ...patch,
});

/** A platform whose answer can change between fetches, and the client talking to it. */
async function setup(
  walletConnect = policy(),
  options: Partial<ConnectOptions> = {},
  ttlSeconds = 60,
) {
  const server = { walletConnect, status: 200, onReport: (() => {}) as (body: string) => void };
  const fake = fakeSignClient();
  const sdk = await createBrim({
    projectId: "brim_proj_x",
    chains: [STELLAR_TESTNET],
    apiUrl: "http://api.test",
    storage: memoryStorage(),
    createSignClient: async () => fake.client,
    fetch: async (url, init) => {
      if (init?.method === "POST") {
        server.onReport(String(init.body));
        if (String(url).endsWith("/logs")) {
          return new Response(JSON.stringify({ id: "42" }), { status: 201 });
        }
        return new Response(null, { status: 204 });
      }
      if (server.status !== 200) {
        const code = server.status === 403 ? "PROJECT_DISABLED" : "INTERNAL";
        return new Response(JSON.stringify({ error: { code, message: code } }), {
          status: server.status,
        });
      }
      const config: SdkConfig = {
        schemaVersion: 1,
        publicId: "brim_proj_x",
        configVersion: 1,
        ttlSeconds,
        environment: "development",
        app: { name: "dApp", origin: "http://localhost:5173" },
        networks: ["testnet"],
        walletConnect: server.walletConnect,
        telemetry: { enabled: false },
      };
      return new Response(JSON.stringify(config));
    },
    ...options,
  });
  const connect = () => {
    const address = fake.stellarAccount();
    fake.next({ accounts: { [STELLAR_TESTNET]: [address] } });
    return sdk.client
      .connectWallet({ walletId: "walletconnect", chains: [STELLAR_TESTNET] })
      .then((connection) => ({ connection, address }));
  };
  return { ...sdk, server, fake, connect };
}

it("reports only the selected wallet and result when connection analytics is enabled", async () => {
  const sdk = await setup(policy({ customerProjectId: SAVED }), { analytics: true });
  const report = vi.fn();
  sdk.server.onReport = report;
  await sdk.connect();
  expect(report).toHaveBeenCalledExactlyOnceWith(
    JSON.stringify({ wallet: "walletconnect", outcome: "connected" }),
  );

  const controller = new AbortController();
  controller.abort();
  await expect(
    sdk.client.connectWallet({
      walletId: "walletconnect",
      chains: [STELLAR_TESTNET],
      signal: controller.signal,
    }),
  ).rejects.toMatchObject({ code: "USER_CANCELED" });
  expect(report).toHaveBeenLastCalledWith(
    JSON.stringify({ wallet: "walletconnect", outcome: "abandoned" }),
  );
});

it("does not report connection outcomes by default", async () => {
  const sdk = await setup(policy({ customerProjectId: SAVED }));
  const report = vi.fn();
  sdk.server.onReport = report;
  await sdk.connect();
  expect(report).not.toHaveBeenCalled();
});

it("uploads a sanitized connection trace only when requested", async () => {
  const sdk = await setup(policy({ customerProjectId: SAVED }));
  const report = vi.fn();
  sdk.server.onReport = report;
  const { address } = await sdk.connect();
  expect(report).not.toHaveBeenCalled();
  expect(sdk.getDiagnosticLogs()).toMatchObject([
    { wallet: "walletconnect", level: "info", code: "CONNECT_STARTED" },
    { wallet: "walletconnect", level: "info", code: "CONNECTED" },
  ]);
  expect(await sdk.submitDiagnosticLogs()).toEqual({ id: "42" });
  const body = report.mock.calls[0]?.[0] as string;
  expect(body).not.toContain(address);
  expect(JSON.parse(body)).toEqual({ entries: sdk.getDiagnosticLogs() });
});

it("reports a connection approved while the page was reloading, once", async () => {
  const storage = memoryStorage();
  const before = await setup(policy({ customerProjectId: SAVED }), { analytics: true, storage });
  before.fake.client.connect = async () => ({
    uri: "wc:asked@2?symKey=x",
    approval: () => new Promise(() => {}),
  });
  await new Promise<void>((shown) => {
    void before.client.connectWallet({
      walletId: "walletconnect",
      chains: [STELLAR_TESTNET],
      onPairingUri: () => shown(),
    });
  });
  const approved = {
    topic: "mine",
    pairingTopic: "asked",
    expiry: Math.floor(Date.now() / 1000) + 600,
    peer: { metadata: { name: "Wallet" } },
    namespaces: {
      stellar: {
        accounts: [`${STELLAR_TESTNET}:${before.fake.stellarAccount()}`],
        methods: ["stellar_signXDR"],
        events: [],
      },
    },
  };
  before.fake.client.session.getAll = () => [approved] as never;

  const report = vi.fn();
  const reload = async () => {
    const page = await setup(policy({ customerProjectId: SAVED }), {
      analytics: true,
      storage,
      createSignClient: async () => before.fake.client,
    });
    page.server.onReport = report;
    await page.client.initialize();
    expect(page.client.getConnections()).toHaveLength(1);
  };
  await reload();
  await reload();
  expect(report).toHaveBeenCalledExactlyOnceWith(
    JSON.stringify({ wallet: "walletconnect", outcome: "connected" }),
  );
});

it("sends the log of a connection that did not finish when analytics is enabled", async () => {
  const sdk = await setup(policy({ customerProjectId: SAVED }), { analytics: true });
  const sent: string[] = [];
  sdk.server.onReport = (body) => sent.push(body);
  const logs = () => sent.map((body) => JSON.parse(body)).filter((body) => body.entries);
  await sdk.connect();
  expect(logs()).toEqual([]);

  const controller = new AbortController();
  controller.abort();
  await expect(
    sdk.client.connectWallet({
      walletId: "walletconnect",
      chains: [STELLAR_TESTNET],
      signal: controller.signal,
    }),
  ).rejects.toMatchObject({ code: "USER_CANCELED" });
  expect(logs()).toMatchObject([
    {
      entries: [
        { wallet: "walletconnect", level: "info", code: "CONNECT_STARTED" },
        { wallet: "walletconnect", level: "warn", code: "USER_CANCELED" },
      ],
    },
  ]);
  expect(logs()[0].entries).toHaveLength(2);
});

it("sends no log by itself when analytics is off", async () => {
  const sdk = await setup(policy({ customerProjectId: SAVED }));
  const report = vi.fn();
  sdk.server.onReport = report;
  const controller = new AbortController();
  controller.abort();
  await expect(
    sdk.client.connectWallet({
      walletId: "walletconnect",
      chains: [STELLAR_TESTNET],
      signal: controller.signal,
    }),
  ).rejects.toMatchObject({ code: "USER_CANCELED" });
  expect(report).not.toHaveBeenCalled();
});

it("requests IP retention only with analytics and the explicit IP setting", async () => {
  const sdk = await setup(policy({ customerProjectId: SAVED }), {
    analytics: true,
    analyticsIpAddresses: true,
  });
  const report = vi.fn();
  sdk.server.onReport = report;
  await sdk.connect();
  expect(report).toHaveBeenCalledExactlyOnceWith(
    JSON.stringify({ wallet: "walletconnect", outcome: "connected", includeIpAddress: true }),
  );
});

it.each([
  ["inline over saved and managed", INLINE, SAVED, MANAGED, "inline_customer", INLINE],
  ["saved over managed", undefined, SAVED, MANAGED, "dashboard_customer", SAVED],
  ["managed last", undefined, null, MANAGED, "managed", MANAGED],
  ["nothing", undefined, null, null, "none", null],
])("resolves the upstream ID: %s", (_, inline, saved, managed, source, projectId) => {
  const binding = managed ? { projectId: managed } : null;
  expect(
    resolveWalletConnect(inline, policy({ customerProjectId: saved, managedBinding: binding })),
  ).toMatchObject({ source, projectId });
});

it.each(["", " ", `${INLINE} `, "https://relay.example.com", "brim_proj_x"])(
  "refuses the malformed override %j without falling back",
  async (walletConnectProjectId) => {
    const sdk = await setup(policy({ customerProjectId: SAVED }), { walletConnectProjectId });
    expect(sdk.getTransportStatus()).toMatchObject({
      source: "inline_customer",
      status: "unavailable",
    });
    await expect(sdk.connect()).rejects.toMatchObject({
      code: "WALLETCONNECT_INVALID_PROJECT_ID",
    });
  },
);

it("connects and signs with a saved ID and no inline one", async () => {
  const sdk = await setup(policy({ customerProjectId: SAVED }));
  const { connection, address } = await sdk.connect();
  await sdk.client.signTransaction(
    {
      connectionId: connection.connectionId,
      chainId: STELLAR_TESTNET,
      accountId: `${STELLAR_TESTNET}:${address}`,
    },
    testPayment(address),
  );
  expect(sdk.getTransportStatus()).toMatchObject({
    source: "dashboard_customer",
    status: "available",
  });
  expect(JSON.stringify(sdk.getTransportStatus())).not.toContain(SAVED);
});

it.each([
  ["no ID anywhere", policy(), {}, "not_configured", "TRANSPORT_NOT_CONFIGURED"],
  [
    "policy off despite an inline ID",
    policy({ enabled: false }),
    { walletConnectProjectId: INLINE },
    "disabled",
    "TRANSPORT_DISABLED",
  ],
])("never starts the relay client with %s", async (_, walletConnect, options, status, code) => {
  const createSignClient = vi.fn();
  const sdk = await setup(walletConnect, { ...options, createSignClient });
  await sdk.client.initialize();
  expect(sdk.client.getState().ready).toBe(true);
  expect(sdk.getTransportStatus().status).toBe(status);
  await expect(sdk.connect()).rejects.toMatchObject({ code });
  expect(createSignClient).not.toHaveBeenCalled();
});

it("stops the relay route when the saved ID changes, but still disconnects", async () => {
  const sdk = await setup(policy({ customerProjectId: SAVED }));
  const { connection } = await sdk.connect();
  sdk.server.walletConnect = policy({ customerProjectId: MANAGED });

  await expect(sdk.refreshConfiguration()).resolves.toMatchObject({
    status: "requires_reinitialization",
  });
  await expect(sdk.connect()).rejects.toMatchObject({ code: "WALLETCONNECT_CONFIG_CHANGED" });
  await sdk.client.disconnectWallet(connection.connectionId);
  expect(sdk.fake.topics()).toEqual([]);
});

it("ignores a saved ID change while an inline one is in use", async () => {
  const sdk = await setup(policy(), { walletConnectProjectId: INLINE });
  sdk.server.walletConnect = policy({ customerProjectId: SAVED });
  await expect(sdk.refreshConfiguration()).resolves.toMatchObject({ source: "inline_customer" });
  await expect(sdk.connect()).resolves.toBeDefined();
});

it("revalidates an expired config before pairing", async () => {
  const sdk = await setup(policy(), { walletConnectProjectId: INLINE }, 0);
  sdk.server.status = 500;
  await expect(sdk.connect()).rejects.toMatchObject({ code: "PROVIDER_UNAVAILABLE" });
  sdk.server.status = 403;
  await expect(sdk.connect()).rejects.toMatchObject({ code: "TRANSPORT_DISABLED" });
  sdk.server.status = 200;
  await expect(sdk.connect()).resolves.toBeDefined();
});

it.each([
  [
    "WebSocket connection closed abnormally with code: 3000 (Project not found)",
    "WALLETCONNECT_INVALID_PROJECT_ID",
    "invalid_project_id",
  ],
  [
    "WebSocket connection closed abnormally with code: 3000 (Unauthorized: origin not allowed)",
    "WALLETCONNECT_ORIGIN_DENIED",
    "origin_denied",
  ],
  [
    "WebSocket connection closed abnormally with code: 1013 (Too many requests)",
    "WALLETCONNECT_RATE_LIMITED",
    "rate_limited",
  ],
])("reports the relay refusal %s", async (message, code, outcome) => {
  const sdk = await setup(policy(), { walletConnectProjectId: INLINE });
  // Like the real client, a refused pairing never settles; only the relayer says why.
  sdk.fake.client.connect = async () => {
    sdk.fake.relayerError(new Error(message));
    return new Promise(() => {});
  };
  await expect(sdk.connect()).rejects.toMatchObject({ code });
  expect(sdk.getTransportStatus()).toMatchObject({ status: "unavailable", reason: { code } });
  await expect(sdk.runDiagnostics()).resolves.toMatchObject({ outcome });
});

it("reports a working relay without sending any ID", async () => {
  const sent: string[] = [];
  const sdk = await setup(policy(), { walletConnectProjectId: INLINE });
  sdk.server.onReport = (body) => sent.push(body);
  sdk.fake.client.connect = async () => ({
    uri: "wc:probe",
    approval: () => new Promise(() => {}),
  });
  await expect(sdk.runDiagnostics()).resolves.toMatchObject({ outcome: "ok" });
  expect(sent).toHaveLength(1);
  expect(sent[0]).not.toContain(INLINE);
  expect(sent[0]).not.toContain("wc:probe");
});

it("refuses a chain the project did not enable", async () => {
  await expect(setup(policy(), { chains: ["stellar:pubnet"] })).rejects.toMatchObject({
    code: "UNSUPPORTED_NETWORK",
  });
});
