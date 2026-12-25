import {
  ConnectButton,
  ConnectPanel,
  ConnectProvider,
  useActiveAccount,
  useBrim,
  useConnectFlow,
  useConnections,
  useTransportStatus,
  type Appearance,
} from "@usebrim/react";
import type { ConnectOptions } from "@usebrim/sdk";
import { STELLAR_PUBNET, STELLAR_TESTNET } from "@usebrim/stellar";
import { StrictMode, useState } from "react";
import { createRoot } from "react-dom/client";
import { apiUrl, metadata } from "./api.js";
import { signAndVerify } from "./message.js";

const projectId: string = import.meta.env.VITE_BRIM_PROJECT_ID ?? "";
const options: ConnectOptions = {
  projectId,
  apiUrl,
  metadata,
  // The first chain is the one the UI connects to.
  chains:
    new URLSearchParams(location.search).get("network") === "mainnet"
      ? [STELLAR_PUBNET]
      : [STELLAR_TESTNET],
  walletConnectProjectId: import.meta.env.VITE_WALLETCONNECT_PROJECT_ID || undefined,
};

/** Level 3: your own markup, with the hook doing the connecting. */
function OwnInterface() {
  const flow = useConnectFlow();
  return (
    <div className="own">
      {flow.step === "select" &&
        (flow.wallets ?? []).map((w) => (
          <button key={w.id} disabled={!w.available} onClick={() => flow.select(w.id)}>
            {w.name}
          </button>
        ))}
      {flow.step !== "select" && <button onClick={flow.back}>Back</button>}
      {flow.step === "connecting" && <p>Check {flow.wallet?.name}…</p>}
      {flow.pairing && (
        <>
          <img src={flow.pairing.qr} alt="Scan with your wallet" width={180} />
          <button onClick={() => void flow.copyLink()}>{flow.copied ? "Copied" : "Copy"}</button>
        </>
      )}
      {flow.error && (
        <p>
          {flow.error.message} <button onClick={flow.retry}>Retry</button>
        </p>
      )}
    </div>
  );
}

function Connected() {
  const { client } = useBrim();
  const connections = useConnections();
  if (!connections.length) return <p>Nothing connected yet.</p>;
  return (
    <ul>
      {connections.map((c) => (
        <li key={c.connectionId}>
          {c.walletId} via {c.transport}{" "}
          <button onClick={() => void client?.disconnectWallet(c.connectionId)}>Disconnect</button>
        </li>
      ))}
    </ul>
  );
}

function SignMessage() {
  const { client } = useBrim();
  const account = useActiveAccount();
  const [result, setResult] = useState("");
  const [busy, setBusy] = useState(false);
  const able = !!account && !!client?.getCapabilities(account).includes("signMessage");

  const sign = async () => {
    if (!client || !account) return;
    setBusy(true);
    setResult("Check your wallet…");
    try {
      const ok = await signAndVerify(client, account);
      setResult(ok ? "Signed and verified." : "The signature does not match the account.");
    } catch (error) {
      setResult((error as Error).message);
    }
    setBusy(false);
  };

  return (
    <div className="row">
      <button disabled={!able || busy} onClick={() => void sign()}>
        Sign a message
      </button>
      <span role="status">
        {result || (account && !able ? "This wallet cannot sign messages." : "")}
      </span>
    </div>
  );
}

function Status() {
  const { status, error } = useBrim();
  const transport = useTransportStatus();
  return (
    <p>
      {error ? error.message : status}
      {transport && `, mobile wallets: ${transport.status}`}
    </p>
  );
}

function Demo() {
  const [theme, setTheme] = useState<NonNullable<Appearance["themeMode"]>>("auto");
  const [accent, setAccent] = useState<string>();
  const [radius, setRadius] = useState(4);
  const [title, setTitle] = useState("");
  const [lobstrFirst, setLobstrFirst] = useState(false);
  const appearance: Appearance = {
    themeMode: theme,
    themeVariables: {
      // Unset until picked, so light and dark each keep their own default.
      "--brim-accent": accent,
      "--brim-border-radius-master": `${radius}px`,
    },
    title: title || undefined,
    // Each wallet's own site icon, loaded from that site. The SDK bundles none.
    walletImages: {
      varial: "https://varialwallet.com/images/apple-touch-icon.png",
      lobstr: "https://lobstr.co/site/apple-touch-icon.png",
      // As served by Stellar Wallets Kit.
      ...Object.fromEntries(
        ["xbull", "albedo", "rabet", "hana", "klever"].map((id) => [
          id,
          `https://stellar.creit.tech/wallet-icons/${id}.png`,
        ]),
      ),
    },
    featuredWalletIds: lobstrFirst ? ["lobstr"] : [],
  };

  return (
    <ConnectProvider options={options} appearance={appearance}>
      <main>
        <h1>Brim UI</h1>
        <Status />
        <p>
          Network:{" "}
          {options.chains[0] === STELLAR_PUBNET ? (
            <>
              <strong>Mainnet</strong> (connect only, nothing is signed) ·{" "}
              <a href="?">switch to Testnet</a>
            </>
          ) : (
            <>
              <strong>Testnet</strong> · <a href="?network=mainnet">switch to Mainnet</a>
            </>
          )}
        </p>

        <h2>Theme</h2>
        <div className="row">
          <label>
            Mode{" "}
            <select value={theme} onChange={(e) => setTheme(e.target.value as typeof theme)}>
              <option>auto</option>
              <option>light</option>
              <option>dark</option>
            </select>
          </label>
          <label>
            Colour{" "}
            <input
              type="color"
              value={accent ?? "#ffc83a"}
              onChange={(e) => setAccent(e.target.value)}
            />
          </label>
          <label>
            Corners{" "}
            <input
              type="range"
              min={0}
              max={8}
              value={radius}
              onChange={(e) => setRadius(Number(e.target.value))}
            />
          </label>
          <label>
            Title <input value={title} onChange={(e) => setTitle(e.target.value)} />
          </label>
          <label>
            <input
              type="checkbox"
              checked={lobstrFirst}
              onChange={(e) => setLobstrFirst(e.target.checked)}
            />{" "}
            LOBSTR first
          </label>
        </div>

        <h2>1. Ready-made button and popup</h2>
        <ConnectButton />

        <h2>2. Panel inside your page</h2>
        <div className="frame">
          <ConnectPanel />
        </div>

        <h2>3. Your own interface</h2>
        <OwnInterface />

        <h2>Connected</h2>
        <Connected />
        <SignMessage />
      </main>
    </ConnectProvider>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    {projectId ? <Demo /> : <p>Set VITE_BRIM_PROJECT_ID to run this demo.</p>}
  </StrictMode>,
);
