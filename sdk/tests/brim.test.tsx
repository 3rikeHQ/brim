// @vitest-environment jsdom
import type { SdkConfig } from "@usebrim/contracts";
import {
  BrimProvider,
  LoginButton,
  networks,
  SignedIn,
  SignedOut,
  stellar,
  useBrim,
  type BrimConfig,
} from "@usebrim/react";
import { createBrim } from "@usebrim/sdk";
import { memoryStorage } from "@usebrim/testing";
import { cleanup, configure, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

configure({ asyncUtilTimeout: 5000 });
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
});

const config: SdkConfig = {
  schemaVersion: 1,
  publicId: "brim_proj_x",
  configVersion: 1,
  ttlSeconds: 60,
  environment: "development",
  app: { name: "dApp", origin: "http://localhost:5173" },
  networks: ["testnet"],
  walletConnect: { enabled: false, customerProjectId: null, managedBinding: null },
  telemetry: { enabled: false },
};

const asked: string[] = [];
const base = {
  projectId: "brim_proj_x",
  networks: [networks.testnet],
  storage: memoryStorage(),
  fetch: async (url: string | URL | Request) => {
    asked.push(String(url));
    return new Response(JSON.stringify(config));
  },
};

function Own() {
  const { status, login } = useBrim();
  return (
    <>
      <p>status: {status}</p>
      <button onClick={() => login()}>My own button</button>
    </>
  );
}

function setup(patch: Partial<BrimConfig> = {}) {
  vi.stubGlobal("PublicKeyCredential", class {});
  render(
    <BrimProvider config={{ ...base, ...patch }}>
      <Own />
      <LoginButton />
      <SignedOut>nobody yet</SignedOut>
      <SignedIn>someone</SignedIn>
    </BrimProvider>,
  );
}

async function open() {
  await screen.findByText("status: ready");
  fireEvent.click(screen.getByText("My own button"));
  return within(await screen.findByRole("dialog"));
}

it("needs only a project and a network, and uses Brim's API", async () => {
  setup();
  const dialog = await open();
  expect(asked.at(-1)).toContain("https://api.getbrim.xyz/v1/sdk/projects/brim_proj_x/config");
  expect(await dialog.findByRole("button", { name: /xBull/ })).toBeTruthy();
  expect(dialog.queryByRole("button", { name: /Face ID/ })).toBeNull();
  expect(screen.getByText("nobody yet")).toBeTruthy();
  expect(screen.queryByText("someone")).toBeNull();
});

it("offers only the passkey when it is the only way in", async () => {
  setup({ loginMethods: ["passkey"] });
  const dialog = await open();
  expect(await dialog.findByRole("button", { name: /Face ID/ })).toBeTruthy();
  expect(dialog.queryByRole("button", { name: /xBull/ })).toBeNull();
  expect(dialog.queryByText(/New to wallets/)).toBeNull();
});

it.each([
  [["passkey", "wallet"] as const, true],
  [["wallet", "passkey"] as const, false],
])("lists ways in in the order %j", async (loginMethods, passkeyFirst) => {
  setup({ loginMethods: [...loginMethods] });
  const dialog = await open();
  const passkey = await dialog.findByRole("button", { name: /Face ID/ });
  const xbull = dialog.getByRole("button", { name: /xBull/ });
  expect(Boolean(passkey.compareDocumentPosition(xbull) & Node.DOCUMENT_POSITION_FOLLOWING)).toBe(
    passkeyFirst,
  );
});

it("takes colours by plain names", async () => {
  setup({
    appearance: {
      accentColor: "#ffffff",
      background: "#000000",
      fieldBackground: "#1a1a1a",
      themeVariables: { "--brim-background": "#111111" },
    },
  });
  await screen.findByText("status: ready");
  const style = screen.getByRole("button", { name: "Login" }).parentElement!.style;
  expect(style.getPropertyValue("--brim-accent")).toBe("#ffffff");
  expect(style.getPropertyValue("--brim-surface")).toBe("#1a1a1a");
  expect(style.getPropertyValue("--brim-background")).toBe("#111111");
});

it("takes the wallets and chains from its adapters", async () => {
  const other = stellar();
  const client = await createBrim({
    ...base,
    chains: ["example:test"],
    adapters: [
      {
        rules: {
          namespace: "example",
          isChain: (chain) => chain === "example:test",
          isAddress: () => true,
          remote: {},
          validatePayload: () => {},
          validateResult: () => {},
        },
        networks: { testnet: "example:test" },
        wallets: () => [
          { id: "ex", name: "Example", transports: ["injected"], chains: ["example:test"] },
        ],
        connectors: () => [],
      },
    ],
  });
  await client.client.initialize();
  const found = await client.client.discoverWallets({ chainId: "example:test" });
  expect(found.map((wallet) => wallet.id)).not.toContain("xbull");
  expect(other.networks.testnet).toBe("stellar:testnet");
});
