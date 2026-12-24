// @vitest-environment jsdom
import type { SdkConfig } from "@3rike-connect/contracts";
import {
  ConnectProvider,
  useActiveAccount,
  useConnectModal,
  use3rikeConnect,
  useTransportStatus,
} from "@3rike-connect/react";
import type { ConnectOptions } from "@3rike-connect/sdk";
import { fakeSignClient, memoryStorage } from "@3rike-connect/testing";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { StrictMode } from "react";
import { afterEach, expect, it } from "vitest";

afterEach(cleanup);

const config: SdkConfig = {
  schemaVersion: 1,
  publicId: "3rc_proj_x",
  configVersion: 1,
  ttlSeconds: 60,
  environment: "development",
  app: { name: "dApp", origin: "http://localhost:5173" },
  networks: ["testnet"],
  walletConnect: { enabled: true, customerProjectId: null, managedBinding: null },
  telemetry: { enabled: false },
};

function App() {
  const { status } = use3rikeConnect();
  const account = useActiveAccount();
  const transport = useTransportStatus();
  const modal = useConnectModal();
  return (
    <>
      <p>status: {status}</p>
      <p>mobile: {transport?.status}</p>
      <p>account: {account?.address ?? "none"}</p>
      <button onClick={() => modal.open()}>Connect wallet</button>
    </>
  );
}

function setup(patch: Partial<ConnectOptions> = {}) {
  const fake = fakeSignClient();
  render(
    <StrictMode>
      <ConnectProvider
        options={{
          projectId: "3rc_proj_x",
          apiUrl: "http://api.test",
          chains: ["stellar:testnet"],
          storage: memoryStorage(),
          createSignClient: async () => fake.client,
          fetch: async () => new Response(JSON.stringify(config)),
          ...patch,
        }}
      >
        <App />
      </ConnectProvider>
    </StrictMode>,
  );
  const openLobstr = async () => {
    await screen.findByText("status: ready");
    fireEvent.click(screen.getByText("Connect wallet"));
    fireEvent.click(await screen.findByRole("button", { name: /LOBSTR/ }));
  };
  return { fake, openLobstr };
}

const id = { walletConnectProjectId: "a".repeat(32) };

it("pairs through the modal, closes it and exposes the account", async () => {
  const { fake, openLobstr } = setup(id);
  const address = fake.stellarAccount();
  fake.next({ accounts: { "stellar:testnet": [address] } });
  await openLobstr();
  await screen.findByText(`account: ${address}`);
  expect(screen.queryByRole("dialog")).toBeNull();
});

it("shows the QR code while waiting, and leaves cleanly on back", async () => {
  const { fake, openLobstr } = setup(id);
  fake.client.connect = async () => ({ uri: "wc:x", approval: () => new Promise(() => {}) });
  await openLobstr();
  await screen.findByAltText("QR code to scan with your wallet");
  fireEvent.click(screen.getByLabelText("Back to wallets"));
  expect(await screen.findByRole("button", { name: /LOBSTR/ })).toBeTruthy();
  expect(screen.queryByRole("alert")).toBeNull();
});

it("explains a refusal in plain words and offers a retry", async () => {
  const { fake, openLobstr } = setup(id);
  fake.client.connect = async () => ({
    uri: "wc:x",
    approval: () => Promise.reject({ code: 5000, message: "User rejected" }),
  });
  await openLobstr();
  expect((await screen.findByRole("alert")).textContent).toContain("declined");
  expect(screen.getByText("Try again")).toBeTruthy();
});

it("disables mobile wallets when no WalletConnect ID exists", async () => {
  setup();
  await screen.findByText("mobile: not_configured");
  await screen.findByText("status: ready");
  fireEvent.click(screen.getByText("Connect wallet"));
  const lobstr = await screen.findByRole("button", { name: /LOBSTR/ });
  expect((lobstr as HTMLButtonElement).disabled).toBe(true);
});
