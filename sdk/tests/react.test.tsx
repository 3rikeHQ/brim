// @vitest-environment jsdom
import type { SdkConfig } from "@usebrim/contracts";
import {
  ConnectButton,
  ConnectPanel,
  ConnectProvider,
  useActiveAccount,
  useConnectFlow,
  useConnectModal,
  useBrim,
  useTransportStatus,
  type Appearance,
} from "@usebrim/react";
import type { ConnectOptions } from "@usebrim/sdk";
import { fakeSignClient, memoryStorage } from "@usebrim/testing";
import { cleanup, configure, fireEvent, render, screen, within } from "@testing-library/react";
import { StrictMode, type ReactNode } from "react";
import { afterEach, expect, it, vi } from "vitest";

// Looking for extensions takes up to 700 ms, too close to the default wait of one second.
configure({ asyncUtilTimeout: 5000 });

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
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
  walletConnect: { enabled: true, customerProjectId: null, managedBinding: null },
  telemetry: { enabled: false },
};

function App() {
  const { status } = useBrim();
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

function setup(
  patch: Partial<ConnectOptions> = {},
  appearance?: Appearance,
  children: ReactNode = <App />,
) {
  const fake = fakeSignClient();
  render(
    <StrictMode>
      <ConnectProvider
        appearance={appearance}
        options={{
          projectId: "brim_proj_x",
          apiUrl: "http://api.test",
          chains: ["stellar:testnet"],
          storage: memoryStorage(),
          createSignClient: async () => fake.client,
          fetch: async () => new Response(JSON.stringify(config)),
          ...patch,
        }}
      >
        {children}
      </ConnectProvider>
    </StrictMode>,
  );
  const openModal = async () => {
    await screen.findByText("status: ready");
    fireEvent.click(screen.getByText("Connect wallet"));
  };
  const openWallet = async () => {
    await openModal();
    fireEvent.click(await screen.findByRole("button", { name: /WalletConnect/ }));
  };
  return { fake, openModal, openWallet };
}

const id = { walletConnectProjectId: "a".repeat(32) };

it("pairs through the modal, closes it and exposes the account", async () => {
  const { fake, openWallet } = setup(id);
  const address = fake.stellarAccount();
  fake.next({ accounts: { "stellar:testnet": [address] } });
  await openWallet();
  await screen.findByText(`account: ${address}`);
  expect(screen.queryByRole("dialog")).toBeNull();
});

it("shows the QR code while waiting, and leaves cleanly on back", async () => {
  const { fake, openWallet } = setup(id);
  fake.client.connect = async () => ({ uri: "wc:x", approval: () => new Promise(() => {}) });
  await openWallet();
  await screen.findByAltText("QR code to scan with your wallet");
  fireEvent.click(screen.getByLabelText("Back to wallets"));
  expect(await screen.findByRole("button", { name: /WalletConnect/ })).toBeTruthy();
  expect(screen.queryByRole("alert")).toBeNull();
});

it("explains a refusal in plain words and offers a retry", async () => {
  const { fake, openWallet } = setup(id);
  fake.client.connect = async () => ({
    uri: "wc:x",
    approval: () => Promise.reject({ code: 5000, message: "User rejected" }),
  });
  await openWallet();
  expect((await screen.findByRole("alert")).textContent).toContain("declined");
  expect(screen.getByText("Try again")).toBeTruthy();
  expect(screen.queryByText("Connection logs")).toBeNull();
});

it("lets users review and submit a connection log from the opted-in popup", async () => {
  const sent = vi.fn();
  const { fake, openWallet } = setup(
    {
      ...id,
      fetch: async (url, options) => {
        if (String(url).endsWith("/logs")) {
          sent(JSON.parse(String(options?.body)));
          return new Response(JSON.stringify({ id: "7" }), { status: 201 });
        }
        return new Response(JSON.stringify(config));
      },
    },
    { enableDiagnosticLogs: true },
  );
  fake.client.connect = async () => ({
    uri: "wc:private-pairing",
    approval: () => Promise.reject({ code: 5000, message: "User rejected" }),
  });
  await openWallet();
  await screen.findByRole("alert");
  expect(sent).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText("Connection logs"));
  expect(
    within(screen.getByRole("list", { name: "Log entries" })).getByText(/USER_REJECTED/),
  ).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Send logs" }));
  expect(await screen.findByText("Report sent. ID 7")).toBeTruthy();
  expect(sent).toHaveBeenCalledExactlyOnceWith({
    entries: [
      { at: expect.any(String), wallet: "walletconnect", level: "info", code: "CONNECT_STARTED" },
      { at: expect.any(String), wallet: "walletconnect", level: "warn", code: "USER_REJECTED" },
    ],
  });
});

it("disables mobile wallets when no WalletConnect ID exists", async () => {
  setup();
  await screen.findByText("mobile: not_configured");
  await screen.findByText("status: ready");
  fireEvent.click(screen.getByText("Connect wallet"));
  const lobstr = await screen.findByRole("button", { name: /WalletConnect/ });
  expect((lobstr as HTMLButtonElement).disabled).toBe(true);
});

it("lists LOBSTR on Testnet as Mainnet only", async () => {
  setup(id);
  await screen.findByText("status: ready");
  fireEvent.click(screen.getByText("Connect wallet"));
  const lobstr = await screen.findByRole("button", { name: /LOBSTR/ });
  expect((lobstr as HTMLButtonElement).disabled).toBe(true);
  expect(lobstr.textContent).toContain("Mainnet only");
});

it("applies order, hidden wallets, title, colours and class names", async () => {
  setup(id, {
    themeMode: "dark",
    themeVariables: { "--brim-accent": "#00ff00" },
    title: "Pick your wallet",
    featuredWalletIds: ["walletconnect", "lobstr"],
    includeWalletIds: ["lobstr", "walletconnect", "varial"],
    excludeWalletIds: ["varial"],
    classNames: { wallet: "my-wallet" },
  });
  await screen.findByText("status: ready");
  fireEvent.click(screen.getByText("Connect wallet"));
  await screen.findByRole("button", { name: /WalletConnect/ });
  const names = [...document.querySelectorAll(".my-wallet .brim-name")].map((e) => e.textContent);
  expect(names).toEqual(["WalletConnect", "LOBSTR"]);
  expect(screen.getByText("Pick your wallet")).toBeTruthy();
  const dialog = document.querySelector("dialog")!;
  expect(dialog.style.getPropertyValue("--brim-accent")).toBe("#00ff00");
  expect(dialog.style.colorScheme).toBe("dark");
});

it("offers Android's own wallet chooser, and remembers the wallet used", async () => {
  vi.spyOn(navigator, "userAgent", "get").mockReturnValue("Mozilla/5.0 (Linux; Android 16)");
  const { fake } = setup(id);
  fake.client.connect = async () => ({ uri: "wc:x", approval: () => new Promise(() => {}) });
  await screen.findByText("status: ready");
  fireEvent.click(screen.getByText("Connect wallet"));
  const chooser = await screen.findByRole("button", { name: /Wallet on this phone/ });
  expect(document.querySelector("dialog .brim-wallet")).toBe(chooser);
  fireEvent.click(chooser);
  const link = await screen.findByRole("link", { name: "Choose a wallet on this phone" });
  expect(link.getAttribute("href")).toBe("wc:x");
});

it("opens the chosen wallet's app on a phone, without another tap", async () => {
  vi.spyOn(navigator, "userAgent", "get").mockReturnValue("Mozilla/5.0 (Linux; Android 16)");
  const open = vi.spyOn(window, "open").mockReturnValue(null);
  const { fake } = setup(id, { includeWalletIds: ["varial"] });
  fake.client.connect = async () => ({ uri: "wc:x", approval: () => new Promise(() => {}) });
  await screen.findByText("status: ready");
  fireEvent.click(screen.getByText("Connect wallet"));
  fireEvent.click(await screen.findByRole("button", { name: /Varial/ }));
  const link = await screen.findByRole("link", { name: "Open Varial (Freighter)" });
  expect(open).toHaveBeenCalledExactlyOnceWith(link.getAttribute("href"), "_self");
  // One button, not a second way that asks which wallet all over again.
  expect(screen.queryByRole("link", { name: "Choose a wallet on this phone" })).toBeNull();
});

it("puts Varial first, as detected, inside its own browser", async () => {
  vi.spyOn(navigator, "userAgent", "get").mockReturnValue(
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4_1 like Mac OS X) FreighterMobile/1.33.30",
  );
  localStorage.setItem("brim:last-wallet", "walletconnect");
  setup(id);
  await screen.findByText("status: ready");
  fireEvent.click(screen.getByText("Connect wallet"));
  const varial = await screen.findByRole("button", { name: /Varial/ });
  expect(varial.textContent).toContain("Detected");
  expect(document.querySelector("dialog .brim-wallet")).toBe(varial);
});

it("tags the last wallet used and lists where to get one", async () => {
  localStorage.setItem("brim:last-wallet", "walletconnect");
  setup(id);
  await screen.findByText("status: ready");
  fireEvent.click(screen.getByText("Connect wallet"));
  const last = await screen.findByRole("button", { name: /WalletConnect/ });
  expect(last.textContent).toContain("Recent");
  expect(document.querySelector("dialog .brim-wallet")).toBe(last);
  fireEvent.click(screen.getByRole("button", { name: "Get a wallet" }));
  const lobstr = screen.getByRole("link", { name: /LOBSTR/ });
  expect(lobstr.getAttribute("href")).toBe("https://lobstr.co/");
});

it("lists only the included wallets, with legal links and no guide", async () => {
  setup(id, {
    includeWalletIds: ["lobstr"],
    enableWalletGuide: false,
    privacyPolicyUrl: "https://example.com/privacy",
  });
  await screen.findByText("status: ready");
  fireEvent.click(screen.getByText("Connect wallet"));
  await screen.findByRole("button", { name: /LOBSTR/ });
  expect(screen.queryByRole("button", { name: /WalletConnect/ })).toBeNull();
  expect(screen.queryByRole("button", { name: "Get a wallet" })).toBeNull();
  expect(screen.getByRole("link", { name: "privacy policy" })).toBeTruthy();
});

it("keeps the rest under More wallets, where they can be searched", async () => {
  setup(id);
  await screen.findByText("status: ready");
  fireEvent.click(screen.getByText("Connect wallet"));
  const more = await screen.findByRole("button", { name: /More wallets/ });
  expect(screen.queryByRole("link", { name: /Rabet/ })).toBeNull();
  fireEvent.click(more);
  expect(screen.getByRole("link", { name: /Rabet/ }).getAttribute("href")).toBe(
    "https://rabet.io/",
  );
  const search = screen.getByRole("searchbox", { name: "Search wallets" });
  fireEvent.change(search, { target: { value: "freighter" } });
  expect(screen.getByRole("button", { name: /Varial/ })).toBeTruthy();
  expect(screen.queryByRole("link", { name: /Rabet/ })).toBeNull();
  fireEvent.change(search, { target: { value: "zzz" } });
  expect(screen.getByText("No wallet by that name.")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Back to wallets" }));
  expect(screen.getByRole("button", { name: /More wallets/ })).toBeTruthy();
});

it("puts the developer's wallets on the first screen", async () => {
  setup(id, { featuredWalletIds: ["rabet", "walletconnect"] });
  await screen.findByText("status: ready");
  fireEvent.click(screen.getByText("Connect wallet"));
  await screen.findByRole("button", { name: /WalletConnect/ });
  const names = [...document.querySelectorAll("dialog .brim-name")].map((e) => e.textContent);
  expect(names).toEqual(["WalletConnect", "Rabet"]);
});

function CustomScreen() {
  const flow = useConnectFlow();
  const account = useActiveAccount();
  return (
    <>
      <p>step: {flow.step}</p>
      <p>account: {account?.address ?? "none"}</p>
      {flow.wallets?.map((wallet) => (
        <button key={wallet.id} onClick={() => flow.select(wallet.id)}>
          use {wallet.id}
        </button>
      ))}
      {flow.pairing && <p>uri: {flow.pairing.uri}</p>}
    </>
  );
}

it("lets a developer draw the whole screen themselves", async () => {
  const { fake } = setup(id, undefined, <CustomScreen />);
  fake.client.connect = async () => ({ uri: "wc:mine", approval: () => new Promise(() => {}) });
  fireEvent.click(await screen.findByText("use walletconnect"));
  await screen.findByText("uri: wc:mine");
  expect(screen.getByText("step: pairing")).toBeTruthy();
  expect(document.querySelector("dialog")).toBeNull();
});

it("connects through an embedded panel, then disconnects from the account popup", async () => {
  // The balance comes from Horizon; the test never leaves the machine.
  vi.stubGlobal("fetch", async () =>
    Response.json({ balances: [{ asset_type: "native", balance: "9494.3300000" }] }),
  );
  const { fake } = setup(
    id,
    undefined,
    <>
      <ConnectButton />
      <ConnectPanel />
    </>,
  );
  const address = fake.stellarAccount();
  fake.next({ accounts: { "stellar:testnet": [address] } });
  fireEvent.click(await screen.findByRole("button", { name: /WalletConnect/ }));
  const account = await screen.findByText(`${address.slice(0, 4)}…${address.slice(-4)}`);
  fireEvent.click(account);
  expect(await screen.findByText("9,494.33 XLM")).toBeTruthy();
  expect(screen.getByText("Connected with WalletConnect")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Disconnect" }));
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(await screen.findByRole("button", { name: "Connect wallet" })).toBeTruthy();
});

it("shows the Brim line at the bottom of the window", async () => {
  await setup(id).openWallet();
  const brand = screen.getByRole("link", { name: /Powered by/ });
  expect(brand.getAttribute("href")).toBe("https://brim.3rike.com");
});

it("offers Face ID first when the developer switches passkey wallets on", async () => {
  vi.stubGlobal("PublicKeyCredential", class {});
  await setup({ passkeyWallet: true }).openModal();
  expect(await screen.findByRole("button", { name: /Face ID or fingerprint/ })).toBeTruthy();
});
