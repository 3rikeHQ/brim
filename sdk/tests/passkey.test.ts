// @vitest-environment jsdom
import { createPasskeyConnector } from "@usebrim/connector-injected";
import { afterEach, expect, it, vi } from "vitest";

afterEach(() => vi.restoreAllMocks());

const ADDRESS = "GDRXE2BQUC3AZNPVFSCEZ76NJ3WWL25FYFK6RGZGIEKWE4SOOHSUJUJ6";
const WALLET = "https://wallet.getbrim.xyz";
const chains = ["stellar:testnet" as const];

/** A popup that answers as the wallet page does. */
function wallet(answer: (request: Record<string, unknown>) => object, origin = WALLET) {
  const popup = { closed: false, close: vi.fn(() => (popup.closed = true)), postMessage: vi.fn() };
  const send = (data: object, from = origin) =>
    window.dispatchEvent(
      new MessageEvent("message", { data, origin: from, source: popup as never }),
    );
  popup.postMessage.mockImplementation((request: Record<string, unknown>, target: string) => {
    expect(target).toBe(WALLET);
    queueMicrotask(() => send({ brim: 1, type: "response", id: request.id, ...answer(request) }));
  });
  vi.spyOn(window, "open").mockImplementation(() => {
    queueMicrotask(() => send({ brim: 1, type: "ready" }));
    return popup as never;
  });
  return { popup, send };
}

it("connects through the popup, remembers the address and closes it", async () => {
  const { popup } = wallet((request) => {
    expect(request).toMatchObject({ method: "connect", network: "testnet" });
    return { result: { address: ADDRESS } };
  });
  const connector = createPasskeyConnector();
  const session = await connector.connect({ walletId: "passkey", chains });
  expect(session.scopes[0]?.accounts[0]).toContain(ADDRESS);
  expect(popup.close).toHaveBeenCalled();
  expect(await createPasskeyConnector().restore()).toHaveLength(1);
  await connector.disconnect(session.connectionId);
  expect(await connector.restore()).toEqual([]);
});

it("passes on a refusal and refuses mainnet without opening anything", async () => {
  wallet(() => ({ error: { code: "USER_REJECTED", message: "no" } }));
  const connector = createPasskeyConnector();
  await expect(connector.connect({ walletId: "passkey", chains })).rejects.toMatchObject({
    code: "USER_REJECTED",
  });
  vi.mocked(window.open).mockClear();
  await expect(
    connector.connect({ walletId: "passkey", chains: ["stellar:pubnet"] }),
  ).rejects.toMatchObject({ code: "UNSUPPORTED_CHAIN" });
  expect(window.open).not.toHaveBeenCalled();
});

it("listens only to the wallet's own address", async () => {
  // The window has been navigated somewhere else, which then claims to be the wallet.
  const { popup } = wallet(() => ({ result: { address: ADDRESS } }), "https://evil.example");
  const connecting = createPasskeyConnector().connect({ walletId: "passkey", chains });
  setTimeout(() => popup.close(), 50);
  await expect(connecting).rejects.toMatchObject({ code: "USER_REJECTED" });
  expect(popup.postMessage).not.toHaveBeenCalled();
});

it("says so when the browser blocks the window", async () => {
  vi.spyOn(window, "open").mockReturnValue(null);
  await expect(
    createPasskeyConnector().connect({ walletId: "passkey", chains }),
  ).rejects.toMatchObject({ code: "PROVIDER_UNAVAILABLE" });
});
