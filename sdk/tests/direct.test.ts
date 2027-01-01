// @vitest-environment jsdom
import { createDirectConnectors } from "@usebrim/connector-injected";
import { STELLAR_TESTNET } from "@usebrim/stellar";
import { afterEach, expect, it, vi } from "vitest";

const ADDRESS = `G${"A".repeat(55)}`;

const mm = vi.hoisted(() => ({ installed: false, passphrases: [] as string[] }));
// The client lives in the connector's own dependencies, so the mock names it there.
vi.mock(
  "../packages/connector-injected/node_modules/@metamask/multichain-api-client/dist/index.mjs",
  () => {
    const accounts: string[] = [];
    const session = () => ({ sessionScopes: { "stellar:pubnet": { accounts } } });
    return {
      isMetamaskInstalled: async () => mm.installed,
      getDefaultTransport: () => ({}),
      getMultichainClient: () => ({
        extendsRpcApi() {
          return this;
        },
        getSession: async () => session(),
        async createSession() {
          accounts.push(`stellar:pubnet:G${"A".repeat(55)}`);
          return session();
        },
        async invokeMethod({ request }: { request: { params: Signing } }) {
          mm.passphrases.push(request.params.opts.networkPassphrase);
          return { signedTxXdr: "mm-signed" };
        },
      }),
    };
  },
);
type Signing = { opts: { networkPassphrase: string } };
const page = window as unknown as Record<string, unknown>;

afterEach(() => {
  for (const name of [
    "$onekey",
    "bitkeep",
    "noir",
    "cactuslink_stellar",
    "scopuly",
    "FordefiProviders",
  ]) {
    delete page[name];
  }
  localStorage.clear();
  vi.restoreAllMocks();
});

const connector = (walletId: string) =>
  createDirectConnectors().find((c) => c.id === `${walletId}-direct`)!;

async function connectAndSign(walletId: string) {
  const wallet = connector(walletId);
  await expect(wallet.detect(walletId)).resolves.toBe("available");
  const session = await wallet.connect({ walletId, chains: [STELLAR_TESTNET] } as never);
  expect(session.scopes[0]!.accounts).toEqual([`${STELLAR_TESTNET}:${ADDRESS}`]);
  return wallet.request({
    chainId: STELLAR_TESTNET,
    address: ADDRESS,
    operation: "signTransaction",
    payload: "unsigned",
  } as never);
}

const sep43 = {
  requestAccess: async () => ({ address: ADDRESS }),
  getAddress: async () => ({ address: ADDRESS }),
  signTransaction: async () => ({ signedTxXdr: "signed" }),
};

it.each([
  ["onekey", "$onekey", { stellar: { ...sep43, getPublicKey: async () => ADDRESS } }],
  [
    "bitget",
    "bitkeep",
    { stellar: { connect: async () => ADDRESS, signTransaction: async () => "signed" } },
  ],
  ["noir", "noir", { stellar: { ...sep43, isNoir: true } }],
  ["cactuslink", "cactuslink_stellar", sep43],
  ["scopuly", "scopuly", { ...sep43, isScopuly: true }],
])("detects %s only when it is on the page, then connects and signs", async (id, name, object) => {
  await expect(connector(id).detect(id)).resolves.toBe("unavailable");
  page[name] = object;
  await expect(connectAndSign(id)).resolves.toMatchObject({ signedTxXdr: "signed" });
});

it("reports a refusal a provider answers with", async () => {
  page.cactuslink_stellar = {
    ...sep43,
    requestAccess: async () => ({ error: "User rejected the request" }),
  };
  await expect(
    connector("cactuslink").connect({ chains: [STELLAR_TESTNET] } as never),
  ).rejects.toMatchObject({ code: "USER_REJECTED" });
});

it("talks to Fordefi through the messages it listens for", async () => {
  page.FordefiProviders = { StellarProvider: {} };
  vi.spyOn(window, "postMessage").mockImplementation((message: unknown) => {
    const { messageId, type } = message as { messageId: number; type: string };
    const reply =
      type === "REQUEST_ACCESS" ? { publicKey: ADDRESS } : { signedTransaction: "signed" };
    queueMicrotask(() =>
      window.dispatchEvent(
        new MessageEvent("message", {
          source: window,
          data: { source: "FREIGHTER_EXTERNAL_MSG_RESPONSE", messagedId: messageId, ...reply },
        }),
      ),
    );
  });
  await expect(connectAndSign("fordefi")).resolves.toMatchObject({ signedTxXdr: "signed" });
});

it("signs with MetaMask on mainnet, and refuses testnet", async () => {
  const metamask = connector("metamask");
  await expect(metamask.detect("metamask")).resolves.toBe("unavailable");
  mm.installed = true;
  await expect(metamask.detect("metamask")).resolves.toBe("available");
  await expect(
    metamask.connect({ walletId: "metamask", chains: [STELLAR_TESTNET] } as never),
  ).rejects.toMatchObject({ code: "UNSUPPORTED_CHAIN" });
  await metamask.connect({ walletId: "metamask", chains: ["stellar:pubnet"] } as never);
  await expect(
    metamask.request({
      chainId: "stellar:pubnet",
      address: ADDRESS,
      operation: "signTransaction",
      payload: "unsigned",
    } as never),
  ).resolves.toMatchObject({ signedTxXdr: "mm-signed" });
  expect(mm.passphrases).toEqual(["Public Global Stellar Network ; September 2015"]);
});
