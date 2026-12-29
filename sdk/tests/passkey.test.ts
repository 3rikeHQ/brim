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

it("shows the wallet in a modal for a project, and answers only its frame", async () => {
  const connector = createPasskeyConnector({ projectId: "brim_proj_x" });
  const connecting = connector.connect({ walletId: "passkey", chains });
  const frame = document.querySelector("iframe")!;
  const source = new URL(frame.src);
  expect(source.origin + source.pathname).toBe(`${WALLET}/frame`);
  expect(source.searchParams.get("project")).toBe("brim_proj_x");
  expect(source.searchParams.get("site")).toBe(location.origin);
  expect(frame.allow).toContain("publickey-credentials-get");

  const inside = frame.contentWindow!;
  const send = (data: object, origin = WALLET) =>
    window.dispatchEvent(new MessageEvent("message", { data, origin, source: inside }));
  const post = vi.spyOn(inside, "postMessage").mockImplementation((request: unknown) => {
    const { id } = request as { id: string };
    queueMicrotask(() => send({ brim: 1, type: "response", id, result: { address: ADDRESS } }));
  });
  send({ brim: 1, type: "ready" }, "https://evil.example");
  expect(post).not.toHaveBeenCalled();
  send({ brim: 1, type: "ready" });
  await expect(connecting).resolves.toMatchObject({ walletId: "passkey" });
  expect(document.querySelector("dialog")).toBeNull();
});

it("closes the modal as a refusal, or moves to a window when asked", async () => {
  const connector = createPasskeyConnector({ projectId: "brim_proj_x" });
  const press = (label: string) =>
    [...document.querySelectorAll("button")]
      .find((button) => (button.getAttribute("aria-label") ?? button.textContent) === label)!
      .click();

  const closed = connector.connect({ walletId: "passkey", chains });
  press("Close");
  await expect(closed).rejects.toMatchObject({ code: "USER_REJECTED" });
  expect(document.querySelector("dialog")).toBeNull();

  wallet(() => ({ result: { address: ADDRESS } }));
  const moved = connector.connect({ walletId: "passkey", chains });
  press("Open in a window");
  expect(document.querySelector("dialog")).toBeNull();
  await expect(moved).resolves.toMatchObject({ walletId: "passkey" });
});

it("offers a window when the wallet will not be framed here", async () => {
  const connecting = createPasskeyConnector({ projectId: "brim_proj_x" }).connect({
    walletId: "passkey",
    chains,
  });
  const inside = document.querySelector("iframe")!.contentWindow!;
  window.dispatchEvent(
    new MessageEvent("message", {
      data: { brim: 1, type: "unavailable" },
      origin: WALLET,
      source: inside,
    }),
  );
  expect(document.querySelector("iframe")).toBeNull();
  wallet(() => ({ result: { address: ADDRESS } }));
  [...document.querySelectorAll("button")]
    .find((button) => button.textContent === "Open the wallet")!
    .click();
  await expect(connecting).resolves.toMatchObject({ walletId: "passkey" });
});
