import { ConnectError, type ChainId, type ConnectClient } from "@3rike-connect/core";
import { buildPairingLink, detectMobilePlatform, wallets } from "@3rike-connect/registry";
import QRCode from "qrcode";
import { useEffect, useRef, useState } from "react";
import { styles } from "./styles.js";

type Wallet = Awaited<ReturnType<ConnectClient["discoverWallets"]>>[number];

type Attempt = {
  wallet: Wallet;
  pairing: { uri: string; qr: string } | null;
  error: ConnectError | null;
};

const NETWORK: Record<string, string> = {
  "stellar:pubnet": "Mainnet",
  "stellar:testnet": "Testnet",
};

/** Written for the person connecting, not the developer. The code is shown beside it. */
function explain({ code }: ConnectError): string {
  if (code === "USER_REJECTED") return "The request was declined in your wallet.";
  if (code === "APPROVAL_EXPIRED") return "The request expired before it was approved.";
  if (code === "PROVIDER_UNAVAILABLE") {
    return "Could not reach the connection service. Check your network and try again.";
  }
  if (code === "UNSUPPORTED_CHAIN" || code === "UNSUPPORTED_METHOD") {
    return "The wallet did not approve signing on this network.";
  }
  if (code.startsWith("WALLETCONNECT_") || code.startsWith("TRANSPORT_")) {
    return "Mobile wallets are unavailable on this site right now.";
  }
  return "Could not connect to the wallet.";
}

const routeLabel = (wallet: Wallet, phone: boolean) => {
  if (!wallet.routes.length) return "Not available here";
  if (wallet.routes.some((r) => r.transport === "injected")) return "Browser extension";
  return phone ? "Wallet app" : "Scan with your phone";
};

export function ConnectModal({
  client,
  chainId,
  onClose,
}: {
  client: ConnectClient;
  chainId: ChainId;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const controller = useRef<AbortController | null>(null);
  const [list, setList] = useState<Wallet[] | null>(null);
  const [attempt, setAttempt] = useState<Attempt | null>(null);
  const [copied, setCopied] = useState(false);
  const platform = detectMobilePlatform(navigator.userAgent, navigator.maxTouchPoints);

  useEffect(() => {
    const element = dialog.current!;
    // The native modal dialog traps focus and closes on Escape.
    if (typeof element.showModal === "function") element.showModal();
    else element.setAttribute("open", "");
    return () => controller.current?.abort();
  }, []);

  useEffect(() => {
    let live = true;
    void client.discoverWallets({ chainId }).then((found) => live && setList(found));
    return () => void (live = false);
  }, [client, chainId]);

  function back() {
    controller.current?.abort();
    controller.current = null;
    setAttempt(null);
    setCopied(false);
  }

  async function connect(wallet: Wallet) {
    back();
    const current = (controller.current = new AbortController());
    /** Ignores anything from an attempt the user has left. */
    const update = (patch: Partial<Attempt>) => {
      if (controller.current !== current) return;
      setAttempt((value) => value && { ...value, ...patch });
    };
    setAttempt({ wallet, pairing: null, error: null });
    try {
      await client.connectWallet({
        walletId: wallet.id,
        chains: [chainId],
        signal: current.signal,
        onPairingUri: (uri) => {
          void QRCode.toString(uri, { type: "svg", margin: 2 }).then((svg) =>
            update({ pairing: { uri, qr: `data:image/svg+xml,${encodeURIComponent(svg)}` } }),
          );
        },
      });
      if (controller.current === current) onClose();
    } catch (error) {
      update({
        pairing: null,
        error:
          error instanceof ConnectError
            ? error
            : new ConnectError("UNKNOWN", "Connection failed", { cause: error }),
      });
    }
  }

  const definition = wallets.find((w) => w.id === attempt?.wallet.id);
  const template = platform ? definition?.mobile[platform] : null;
  const pairing = attempt?.pairing;
  const link = pairing && template ? buildPairingLink(template, pairing.uri) : null;
  const qr = pairing && (
    <img className="rike-qr" src={pairing.qr} alt="QR code to scan with your wallet" />
  );

  return (
    <dialog ref={dialog} className="rike-modal" aria-labelledby="rike-title" onClose={onClose}>
      <style>{styles}</style>
      <header>
        {attempt ? (
          <button type="button" className="rike-icon" onClick={back} aria-label="Back to wallets">
            ←
          </button>
        ) : (
          <span />
        )}
        <h2 id="rike-title">{attempt ? attempt.wallet.name : "Connect a wallet"}</h2>
        <button type="button" className="rike-icon" onClick={onClose} aria-label="Close">
          ✕
        </button>
      </header>
      <p className="rike-network">Stellar {NETWORK[chainId] ?? chainId}</p>

      {!attempt && (
        <ul className="rike-list">
          {list === null && <li role="status">Looking for wallets…</li>}
          {list?.map((wallet) => (
            <li key={wallet.id}>
              <button
                type="button"
                className="rike-wallet"
                disabled={!wallet.routes.length}
                onClick={() => void connect(wallet)}
              >
                <span>{wallet.name}</span>
                <small>{routeLabel(wallet, platform !== null)}</small>
              </button>
            </li>
          ))}
        </ul>
      )}

      {attempt?.error && (
        <div className="rike-body">
          <p role="alert">{explain(attempt.error)}</p>
          <small>{attempt.error.code}</small>
          <button
            type="button"
            className="rike-primary"
            onClick={() => void connect(attempt.wallet)}
          >
            Try again
          </button>
        </div>
      )}

      {attempt && !attempt.error && (
        <div className="rike-body">
          {!pairing && <p role="status">Waiting for your wallet…</p>}
          {pairing && (
            <>
              {link && (
                // A separate tap keeps the browser's permission to open another app.
                <a className="rike-primary" href={link}>
                  Open {attempt.wallet.name}
                </a>
              )}
              {platform ? (
                <details>
                  <summary>Show QR code</summary>
                  {qr}
                </details>
              ) : (
                qr
              )}
              <button
                type="button"
                className="rike-secondary"
                onClick={() =>
                  void navigator.clipboard.writeText(pairing.uri).then(() => setCopied(true))
                }
              >
                {copied ? "Copied" : "Copy link"}
              </button>
              {platform && !link && (
                <p>
                  {attempt.wallet.name} cannot be opened from here. Scan the code from another
                  screen, or paste the link if your wallet accepts one.
                </p>
              )}
              {definition?.guide && <p>{definition.guide}</p>}
              <p>
                <small>
                  Nothing happening? Check your wallet is on {NETWORK[chainId] ?? chainId}.
                </small>
              </p>
              <p role="status">Waiting for approval…</p>
            </>
          )}
        </div>
      )}
    </dialog>
  );
}
