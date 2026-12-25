import {
  createDirectConnector,
  createVarialConnector,
  type DirectWallet,
  type VarialApi,
} from "@usebrim/connector-injected";
import { createWalletConnectConnector } from "@usebrim/connector-walletconnect";
import {
  createClient,
  type ChainId,
  type ClientOptions,
  type SigningTarget,
  type WalletDescriptor,
} from "@usebrim/core";
import { wallets } from "@usebrim/registry";
import { passphraseFor, STELLAR_PUBNET, STELLAR_TESTNET, stellarAdapter } from "@usebrim/stellar";
import {
  fakeSignClient,
  memoryStorage,
  mockAdapter,
  signMessage,
  signXdr,
  testPayment,
} from "@usebrim/testing";
import { Keypair } from "@stellar/stellar-sdk";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const ETH = "eip155:1";
const BASE = "eip155:8453";
const SOL = "solana:mockref";
const CHAINS: ChainId[] = [STELLAR_TESTNET, STELLAR_PUBNET, ETH, BASE, SOL];
const metadata = { name: "t", description: "t", url: "https://example.com", icons: [] };
const mockWallet: WalletDescriptor = {
  id: "mock",
  name: "Mock multi-chain",
  transports: ["walletconnect"],
  chains: CHAINS,
};

function setup(
  options: Partial<ClientOptions> = {},
  fake = fakeSignClient(),
  storage = memoryStorage(),
) {
  const adapters = [stellarAdapter(), mockAdapter("eip155"), mockAdapter("solana")];
  const client = createClient({
    chains: CHAINS,
    adapters,
    wallets: [...wallets, mockWallet],
    storage,
    requestTimeoutMs: 200,
    connectors: [
      createWalletConnectConnector({
        projectId: "test",
        metadata,
        adapters,
        storage,
        createSignClient: async () => fake.client,
      }),
    ],
    ...options,
  });

  async function stellar(walletId = "walletconnect", address = fake.stellarAccount()) {
    fake.next({ accounts: { [STELLAR_TESTNET]: [address] } });
    const connection = await client.connectWallet({ walletId, chains: [STELLAR_TESTNET] });
    const target: SigningTarget = {
      connectionId: connection.connectionId,
      chainId: STELLAR_TESTNET,
      accountId: `${STELLAR_TESTNET}:${address}`,
    };
    const sign = (xdr = testPayment(address)) =>
      client.signTransaction<{ signedTxXdr: string }>(target, xdr);
    return { connection, address, target, sign };
  }

  async function mock(accounts: Partial<Record<ChainId, string[]>>) {
    fake.next({ accounts });
    return client.connectWallet({ walletId: "mock", chains: Object.keys(accounts) as ChainId[] });
  }

  return { client, fake, storage, stellar, mock };
}

describe("independent connections", () => {
  it("keeps two Stellar wallets on one chain separate", async () => {
    const { client, stellar } = setup();
    const a = await stellar("varial");
    const b = await stellar("walletconnect");
    expect(client.getConnections({ chainId: STELLAR_TESTNET })).toHaveLength(2);
    // The second wallet must not take over the existing selection.
    expect(client.getActiveAccount(STELLAR_TESTNET)).toEqual(a.target);

    client.setActiveAccount(STELLAR_TESTNET, b.target);
    await expect(b.sign()).resolves.toHaveProperty("signedTxXdr");
    await expect(a.sign()).resolves.toHaveProperty("signedTxXdr");

    await client.disconnectWallet(b.connection.connectionId);
    expect(client.getConnections()).toHaveLength(1);
    // Never silently switches to another account.
    expect(client.getActiveAccount(STELLAR_TESTNET)).toBeNull();
    await expect(b.sign()).rejects.toMatchObject({ code: "SESSION_REVOKED" });
  });

  it("holds the same account reached through two connections", async () => {
    const { client, stellar } = setup();
    const a = await stellar();
    const b = await stellar("varial", a.address);
    expect(a.target.accountId).toBe(b.target.accountId);
    expect(a.target.connectionId).not.toBe(b.target.connectionId);
    client.setActiveAccount(STELLAR_TESTNET, b.target);
    expect(client.getActiveAccount(STELLAR_TESTNET)).toEqual(b.target);
  });

  it("selects per chain across three namespaces", async () => {
    const { client, fake, stellar, mock } = setup();
    const x = await stellar();
    const evm = await mock({ [ETH]: ["0xAbC"], [BASE]: ["0xAbC"] });
    const sol = await mock({ [SOL]: ["SoLaNa"] });
    // Same raw address on two chains is two scoped accounts, with case preserved.
    expect(evm.scopes.map((s) => s.accounts)).toEqual([["eip155:1:0xAbC"], ["eip155:8453:0xAbC"]]);
    const onBase = client.getActiveAccount(BASE)!;
    await expect(client.signTransaction(onBase, { from: "0xAbC" })).resolves.toBeDefined();
    expect(fake.requests.at(-1)).toMatchObject({ chainId: BASE });

    await client.disconnectWallet(evm.connectionId);
    expect(client.getActiveAccount(ETH)).toBeNull();
    expect(client.getActiveAccount(STELLAR_TESTNET)).toEqual(x.target);
    expect(client.getActiveAccount(SOL)?.connectionId).toBe(sol.connectionId);
    await expect(x.sign()).resolves.toBeDefined();
  });

  it("grants only what the wallet approved", async () => {
    const { client, fake, mock } = setup();
    const evm = await mock({ [ETH]: ["0x1"] });
    const accountId = "eip155:1:0x1" as const;
    const target = { connectionId: evm.connectionId, accountId, chainId: BASE } as const;
    expect(client.getCapabilities(target)).toEqual([]);
    await expect(client.signTransaction(target, { from: "0x1" })).rejects.toMatchObject({
      code: "CHAIN_MISMATCH",
    });
    expect(fake.requests).toHaveLength(0);
  });

  it("rejects a wrong-chain payload or unknown account before prompting", async () => {
    const { client, fake, stellar, mock } = setup();
    const x = await stellar();
    await mock({ [ETH]: ["0x1"] });
    await expect(client.signTransaction(x.target, { from: "0x1" })).rejects.toMatchObject({
      code: "INVALID_PAYLOAD",
    });
    await expect(
      client.signTransaction(client.getActiveAccount(ETH)!, testPayment(x.address)),
    ).rejects.toMatchObject({ code: "INVALID_PAYLOAD" });
    const stranger = `${STELLAR_TESTNET}:${Keypair.random().publicKey()}` as const;
    await expect(
      client.signTransaction({ ...x.target, accountId: stranger }, testPayment(x.address)),
    ).rejects.toMatchObject({ code: "ACCOUNT_MISMATCH" });
    expect(fake.requests).toHaveLength(0);
  });
});

describe("requests", () => {
  it.each([
    [
      "altered payload",
      (k: Keypair, a: string) => signXdr(testPayment(a, STELLAR_TESTNET, "9"), k),
    ],
    ["another key", (_: Keypair, a: string) => signXdr(testPayment(a), Keypair.random())],
    ["no signature", (_: Keypair, a: string) => testPayment(a)],
    ["garbage", () => "AAAA"],
  ])("rejects a response with %s", async (_name, forge) => {
    const { fake, stellar } = setup();
    const x = await stellar();
    fake.respond = async () => ({ signedXDR: forge(Keypair.random(), x.address) });
    await expect(x.sign()).rejects.toHaveProperty(
      "code",
      expect.stringMatching(/^(INVALID_|SIGNATURE_)/),
    );
  });

  it("rejects a signature made for the other network", async () => {
    const { fake, stellar } = setup();
    const x = await stellar();
    fake.respond = (params) => fake.sign({ ...params, chainId: STELLAR_PUBNET });
    await expect(x.sign()).rejects.toMatchObject({ code: "SIGNATURE_VALIDATION_FAILED" });
    expect(passphraseFor(STELLAR_PUBNET)).not.toBe(passphraseFor(STELLAR_TESTNET));
  });

  it("records a rejection and keeps the connection", async () => {
    const { client, fake, stellar } = setup();
    const x = await stellar();
    fake.respond = async () => Promise.reject({ code: 5000, message: "User rejected" });
    await expect(x.sign()).rejects.toMatchObject({ code: "USER_REJECTED" });
    expect(Object.values(client.getState().requests)).toMatchObject([{ status: "rejected" }]);
    expect(client.getConnections()).toHaveLength(1);
  });

  it("reports a timeout as unknown and does not prompt again", async () => {
    const { client, fake, stellar } = setup();
    const x = await stellar();
    const other = await stellar("varial");
    const respond = fake.respond;
    fake.respond = () => new Promise(() => {});
    await expect(x.sign()).rejects.toMatchObject({ code: "UNKNOWN_OUTCOME" });
    expect(Object.values(client.getState().requests)).toMatchObject([{ status: "unknown" }]);
    await expect(x.sign()).rejects.toMatchObject({ code: "REQUEST_IN_PROGRESS" });
    expect(fake.requests).toHaveLength(1);
    // Another connection is not blocked on desktop.
    fake.respond = respond;
    await expect(other.sign()).resolves.toBeDefined();
  });

  it("serializes mobile wallet handoffs when asked to", async () => {
    const { fake, stellar } = setup({ serializeRemoteRequests: true });
    const a = await stellar();
    const b = await stellar("varial");
    fake.respond = () => new Promise(() => {});
    const first = a.sign().catch((error) => error);
    await expect(b.sign()).rejects.toMatchObject({ code: "REQUEST_IN_PROGRESS" });
    await first;
  });

  it("discards a reply that arrives after the session was deleted", async () => {
    const { client, fake, stellar } = setup();
    const x = await stellar();
    const respond = fake.respond;
    fake.respond = async (params) => {
      fake.emit("session_delete", fake.topics()[0]!);
      return respond(params);
    };
    await expect(x.sign()).rejects.toMatchObject({ code: "SESSION_REVOKED" });
    expect(client.getConnections()).toEqual([]);
  });

  it("ends only the expired session", async () => {
    const { client, fake, stellar } = setup();
    await stellar();
    const b = await stellar("varial");
    fake.emit("session_expire", fake.topics()[0]!);
    expect(client.getConnections().map((c) => c.connectionId)).toEqual([b.connection.connectionId]);
  });
});

describe("direct wallets", () => {
  // `window` is absent here; the connector only needs it to exist.
  beforeAll(() => void vi.stubGlobal("window", globalThis));
  afterAll(() => void vi.unstubAllGlobals());

  it("connects, restores from the saved address and refuses another signer", async () => {
    const storage = memoryStorage();
    const fake = fakeSignClient();
    const address = fake.stellarAccount();
    const wallet: DirectWallet = {
      walletId: "rabet",
      chains: [STELLAR_TESTNET],
      detect: async () => true,
      getAddress: async () => address,
      // Signs with a different key than the one it shared.
      sign: async (xdr) => signXdr(xdr, Keypair.random()),
    };
    const direct = () => [createDirectConnector(wallet, { storage })];
    const first = setup({ connectors: direct(), storage }, fake, storage);
    await first.client.connectWallet({ walletId: "rabet", chains: [STELLAR_TESTNET] });
    const second = setup({ connectors: direct(), storage }, fake, storage);
    await second.client.initialize();
    const target = second.client.getActiveAccount(STELLAR_TESTNET)!;
    expect(target.accountId).toBe(`${STELLAR_TESTNET}:${address}`);
    await expect(second.client.signTransaction(target, testPayment(address))).rejects.toMatchObject(
      { code: "SIGNATURE_VALIDATION_FAILED" },
    );
  });
});

describe("connection lifecycle", () => {
  it("restores connections and per-chain selections after a reload", async () => {
    const first = setup();
    await first.stellar("varial");
    const b = await first.stellar("walletconnect");
    first.client.setActiveAccount(STELLAR_TESTNET, b.target);

    const second = setup({}, first.fake, first.storage);
    expect(second.client.getState().ready).toBe(false);
    await second.client.initialize();
    expect(second.client.getState().ready).toBe(true);
    expect(second.client.getConnections()).toHaveLength(2);
    expect(second.client.getActiveAccount(STELLAR_TESTNET)).toEqual(b.target);
    expect(first.fake.requests).toHaveLength(0);
  });

  it("accepts an approval that arrived after the page was reloaded", async () => {
    const first = setup();
    first.fake.client.connect = async () => ({
      uri: "wc:asked@2?symKey=x",
      approval: () => new Promise(() => {}),
    });
    await new Promise<void>((shown) => {
      void first.client.connectWallet({
        walletId: "walletconnect",
        chains: [STELLAR_TESTNET],
        onPairingUri: () => shown(),
      });
    });

    // The wallet approves while nothing is listening.
    const address = first.fake.stellarAccount();
    const approved = (pairingTopic: string, topic: string) => ({
      topic,
      pairingTopic,
      expiry: Math.floor(Date.now() / 1000) + 600,
      peer: { metadata: { name: "Wallet" } },
      namespaces: {
        stellar: {
          accounts: [`${STELLAR_TESTNET}:${address}`],
          methods: ["stellar_signXDR"],
          events: [],
        },
      },
    });
    const held = [approved("asked", "mine"), approved("never-asked", "other")];
    first.fake.client.session.getAll = () => held as never;

    const second = setup({}, first.fake, first.storage);
    await second.client.initialize();
    expect(second.client.getConnections()).toHaveLength(1);
    expect(second.client.getActiveAccount(STELLAR_TESTNET)?.accountId).toBe(
      `${STELLAR_TESTNET}:${address}`,
    );
  });

  it("rejects a wallet that approved no signing method", async () => {
    const { client, fake } = setup();
    fake.next({
      accounts: { [STELLAR_TESTNET]: [fake.stellarAccount()] },
      methods: ["stellar_getNetwork"],
    });
    await expect(
      client.connectWallet({ walletId: "walletconnect", chains: [STELLAR_TESTNET] }),
    ).rejects.toMatchObject({ code: "UNSUPPORTED_METHOD" });
    expect(client.getConnections()).toEqual([]);
    expect(fake.topics()).toEqual([]);
  });

  it("rejects a wallet that approved only another network", async () => {
    const { client, fake } = setup();
    fake.next({ accounts: { [STELLAR_PUBNET]: [fake.stellarAccount()] } });
    await expect(
      client.connectWallet({ walletId: "walletconnect", chains: [STELLAR_TESTNET] }),
    ).rejects.toMatchObject({ code: "UNSUPPORTED_METHOD" });
  });

  it("cancels a pending connect without leaving a session", async () => {
    const { client, fake } = setup();
    fake.next({ accounts: { [STELLAR_TESTNET]: [fake.stellarAccount()] } });
    const pending = client.connectWallet({
      walletId: "walletconnect",
      chains: [STELLAR_TESTNET],
      onPairingUri: () => client.cancelConnection(),
    });
    await expect(pending).rejects.toMatchObject({ code: "USER_CANCELED" });
    expect(client.getState().attempt?.status).toBe("canceled");
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(fake.topics()).toEqual([]);
  });

  it("reports an unreachable relay instead of waiting forever", async () => {
    const fake = fakeSignClient();
    fake.client.connect = () => new Promise(() => {});
    const adapters = [stellarAdapter()];
    const client = createClient({
      chains: [STELLAR_TESTNET],
      adapters,
      wallets,
      storage: memoryStorage(),
      connectors: [
        createWalletConnectConnector({
          projectId: "test",
          metadata,
          adapters,
          storage: memoryStorage(),
          createSignClient: async () => fake.client,
          pairingTimeoutMs: 50,
        }),
      ],
    });
    await expect(
      client.connectWallet({ walletId: "walletconnect", chains: [STELLAR_TESTNET] }),
    ).rejects.toMatchObject({ code: "PROVIDER_UNAVAILABLE" });
  });

  it("says when mobile wallets lack a WalletConnect project ID", async () => {
    const { client } = setup({ connectors: [] });
    await expect(
      client.connectWallet({ walletId: "walletconnect", chains: [STELLAR_TESTNET] }),
    ).rejects.toMatchObject({ code: "TRANSPORT_NOT_CONFIGURED" });
  });
});

describe("message signing over WalletConnect", () => {
  it("returns a signature only when it is the account signing that message", async () => {
    const { client, fake, stellar } = setup();
    const { target } = await stellar();
    expect(client.getCapabilities(target)).toContain("signMessage");
    await expect(client.signMessage(target, "Sign in")).resolves.toHaveProperty("signedMessage");
    expect(fake.requests.at(-1)!.request).toEqual({
      method: "stellar_signMessage",
      params: { message: "Sign in" },
    });
    fake.respond = async () => ({ signature: signMessage("Sign in", Keypair.random()) });
    await expect(client.signMessage(target, "Sign in")).rejects.toMatchObject({
      code: "SIGNATURE_VALIDATION_FAILED",
    });
  });

  it("never sends a message to a wallet that did not approve it", async () => {
    const { client, fake } = setup();
    const address = fake.stellarAccount();
    fake.next({ accounts: { [STELLAR_TESTNET]: [address] }, methods: ["stellar_signXDR"] });
    const connection = await client.connectWallet({
      walletId: "walletconnect",
      chains: [STELLAR_TESTNET],
    });
    const target: SigningTarget = {
      connectionId: connection.connectionId,
      chainId: STELLAR_TESTNET,
      accountId: `${STELLAR_TESTNET}:${address}`,
    };
    await expect(client.signMessage(target, "Sign in")).rejects.toMatchObject({
      code: "UNSUPPORTED_METHOD",
    });
    expect(fake.requests).toEqual([]);
  });
});

describe("varial extension", () => {
  const keypair = Keypair.random();
  const api = (overrides: Partial<VarialApi> = {}): VarialApi => ({
    isConnected: async () => ({ isConnected: true }),
    isAllowed: async () => ({ isAllowed: true }),
    requestAccess: async () => ({ address: keypair.publicKey() }),
    getAddress: async () => ({ address: keypair.publicKey() }),
    getNetwork: async () => ({ networkPassphrase: passphraseFor(STELLAR_TESTNET) }),
    signTransaction: async (xdr) => ({
      signedTxXdr: signXdr(xdr, keypair),
      signerAddress: keypair.publicKey(),
    }),
    signMessage: async (message) => ({
      // Older extensions answer with bytes.
      signedMessage: Uint8Array.from(Buffer.from(signMessage(message, keypair), "base64")),
      signerAddress: keypair.publicKey(),
    }),
    disconnect: async () => ({}),
    ...overrides,
  });
  const connector = (overrides?: Partial<VarialApi>) =>
    createVarialConnector({ loadApi: async () => api(overrides), storage: memoryStorage() });
  const request = () => ({
    connectionId: "varial-extension",
    chainId: STELLAR_TESTNET,
    address: keypair.publicKey(),
    operation: "signTransaction" as const,
    payload: testPayment(keypair.publicKey()),
  });
  const context = { walletId: "varial", chains: [STELLAR_TESTNET] as ChainId[] };

  it("connects, signs and restores", async () => {
    const direct = connector();
    await direct.connect(context);
    await expect(direct.request(request())).resolves.toHaveProperty("signedTxXdr");
    await expect(direct.restore()).resolves.toHaveLength(1);
  });

  it("signs a message, whichever form the extension answers in", async () => {
    const direct = connector();
    await direct.connect(context);
    const answer = await direct.request({
      ...request(),
      operation: "signMessage",
      payload: "Sign in",
    });
    expect(answer).toEqual({
      signedMessage: signMessage("Sign in", keypair),
      signerAddress: keypair.publicKey(),
    });
  });

  it("refuses an extension on the wrong network", async () => {
    const direct = connector({
      getNetwork: async () => ({ networkPassphrase: passphraseFor(STELLAR_PUBNET) }),
    });
    await expect(direct.connect(context)).rejects.toMatchObject({ code: "CHAIN_MISMATCH" });
  });

  it("maps the extension's decline code", async () => {
    const direct = connector({
      signTransaction: async () => ({
        signedTxXdr: "",
        signerAddress: "",
        error: { code: -4, message: "The user rejected this request." },
      }),
    });
    await expect(direct.request(request())).rejects.toMatchObject({ code: "USER_REJECTED" });
  });

  it("is unavailable without a browser", async () => {
    await expect(connector().detect("varial")).resolves.toBe("unavailable");
  });
});
