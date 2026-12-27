// @vitest-environment jsdom
import { createDirectConnectors } from "@usebrim/connector-injected";
import { STELLAR_TESTNET } from "@usebrim/stellar";
import { afterEach, expect, it, vi } from "vitest";

const ADDRESS = `G${"A".repeat(55)}`;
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
