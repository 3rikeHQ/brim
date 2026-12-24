import type { ChainId } from "@3rike-connect/core";
import { wallets as registry } from "@3rike-connect/registry";
import { useId, useState } from "react";
import { classFor, isListed, themeStyle, type Appearance, type Part } from "./appearance.js";
import { useContextValue } from "./context.js";
import { useConnectFlow, type FlowWallet } from "./flow.js";
import { useStyles } from "./styles.js";

const VIA: Record<FlowWallet["via"], string> = {
  extension: "Browser extension",
  app: "Opens the app",
  qr: "Scan with your phone",
  none: "Not available here",
};

const TAG = { detected: "Detected", recent: "Recent" };

const ICONS = {
  back: "M14.5 5.5 8 12l6.5 6.5",
  close: "M6.5 6.5l11 11M17.5 6.5l-11 11",
  next: "M9.5 6 15.5 12l-6 6",
  out: "M8 16 16 8M9 8h7v7",
  scan: "M4 9V6a2 2 0 0 1 2-2h3M15 4h3a2 2 0 0 1 2 2v3M20 15v3a2 2 0 0 1-2 2h-3M9 20H6a2 2 0 0 1-2-2v-3M8 8h3v3H8zM13 13h3v3h-3zM13 8h3M8 13v3",
};

function Icon({ name }: { name: keyof typeof ICONS }) {
  return (
    <svg className="rike-svg" viewBox="0 0 24 24" aria-hidden="true">
      <path d={ICONS[name]} />
    </svg>
  );
}

/** Your image when given; otherwise a scan mark for WalletConnect, or the initial. */
function WalletImage({ id, name, url }: { id: string; name: string; url?: string | null }) {
  return url ? (
    <img className="rike-image" src={url} alt="" />
  ) : (
    <span className="rike-image rike-monogram" aria-hidden="true">
      {id === "walletconnect" ? <Icon name="scan" /> : name.charAt(0)}
    </span>
  );
}

export type ConnectPanelProps = {
  chainId?: ChainId;
  onConnected?: () => void;
  /** Shows a close button. */
  onClose?: () => void;
  /** Overrides the provider's appearance for this panel. */
  appearance?: Appearance;
  titleId?: string;
};

/** The connect screens without a dialog, to place in your own page or popup. */
export function ConnectPanel(props: ConnectPanelProps) {
  const context = useContextValue();
  const appearance = { ...context.appearance, ...props.appearance };
  const flow = useConnectFlow({ chainId: props.chainId, onConnected: props.onConnected });
  const ownId = useId();
  const css = (part: Part, base: string) => classFor(appearance, part, base);
  useStyles(appearance.unstyled);

  const [guide, setGuide] = useState(false);
  const { pairing, wallet, step } = flow;
  const browsing = guide && step === "select";
  const selecting = step === "select" && !guide;
  const image = wallet && <WalletImage id={wallet.id} name={wallet.name} url={wallet.iconUrl} />;
  const legal = [
    ["Terms", appearance.termsConditionsUrl],
    ["Privacy policy", appearance.privacyPolicyUrl],
  ].filter((entry): entry is [string, string] => Boolean(entry[1]));

  const qr = pairing && (
    <div className="rike-qr-frame">
      <img
        className={css("qr", "rike-qr")}
        src={pairing.qr}
        alt="QR code to scan with your wallet"
      />
      <span className="rike-qr-centre">{image}</span>
    </div>
  );

  return (
    <div className={css("panel", "rike-panel")} style={themeStyle(appearance)}>
      <header className={css("header", "rike-header")}>
        {selecting ? (
          <span />
        ) : (
          <button
            type="button"
            className="rike-icon"
            onClick={() => (guide ? setGuide(false) : flow.back())}
            aria-label="Back to wallets"
          >
            <Icon name="back" />
          </button>
        )}
        <h2 id={props.titleId ?? ownId} className={css("title", "rike-title")}>
          {browsing ? "Get a wallet" : (wallet?.name ?? appearance.title ?? "Connect a wallet")}
        </h2>
        {props.onClose ? (
          <button type="button" className="rike-icon" onClick={props.onClose} aria-label="Close">
            <Icon name="close" />
          </button>
        ) : (
          <span />
        )}
      </header>

      {selecting && appearance.logoUrl && (
        <img className="rike-brand" src={appearance.logoUrl} alt="" />
      )}

      {browsing && (
        <ul className={css("walletList", "rike-list")}>
          {registry
            .filter((w) => w.id !== "walletconnect" && isListed(appearance, w.id))
            .map((w) => (
              <li key={w.id}>
                <a
                  className={css("wallet", "rike-wallet")}
                  href={w.homePage}
                  target="_blank"
                  rel="noreferrer"
                >
                  <WalletImage id={w.id} name={w.name} url={appearance.walletImages?.[w.id]} />
                  <span className="rike-label">
                    <span className="rike-name">{w.name}</span>
                    <small>Visit website</small>
                  </span>
                  <span className="rike-end">
                    <Icon name="out" />
                  </span>
                </a>
              </li>
            ))}
        </ul>
      )}

      {selecting && (
        <ul className={css("walletList", "rike-list")}>
          {flow.wallets === null && <li role="status">Looking for wallets…</li>}
          {flow.wallets?.map((w) => (
            <li key={w.id}>
              <button
                type="button"
                className={css("wallet", "rike-wallet")}
                disabled={!w.available}
                onClick={() => flow.select(w.id)}
              >
                <WalletImage id={w.id} name={w.name} url={w.iconUrl} />
                <span className="rike-label">
                  <span className="rike-name">{w.name}</span>
                  <small>{w.note ?? VIA[w.via]}</small>
                </span>
                <span className="rike-end">
                  {w.tag && <span className="rike-tag">{TAG[w.tag]}</span>}
                  {w.available && <Icon name="next" />}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {flow.error && (
        <div className={css("error", "rike-body")}>
          <div className="rike-hero rike-failed">{image}</div>
          <p role="alert">{flow.error.message}</p>
          <small>{flow.error.code}</small>
          <button
            type="button"
            className={css("primaryButton", "rike-primary")}
            onClick={flow.retry}
          >
            Try again
          </button>
        </div>
      )}

      {step === "connecting" && (
        <div className="rike-body">
          <div className="rike-hero rike-waiting">{image}</div>
          <p role="status">Waiting for your wallet…</p>
        </div>
      )}

      {step === "pairing" && pairing && (
        <div className="rike-body">
          {flow.isMobile ? <div className="rike-hero rike-waiting">{image}</div> : qr}
          <p role="status">
            {flow.isMobile ? "Approve in your wallet" : "Scan with your wallet to connect"}
          </p>
          {flow.guide && <p className="rike-hint">{flow.guide}</p>}
          {pairing.deepLink && (
            // A separate tap keeps the browser's permission to open another app.
            <a className={css("primaryButton", "rike-primary")} href={pairing.deepLink}>
              Open {wallet?.name}
            </a>
          )}
          {pairing.systemLink && (
            <a
              className={
                pairing.deepLink
                  ? css("secondaryButton", "rike-secondary")
                  : css("primaryButton", "rike-primary")
              }
              href={pairing.systemLink}
            >
              Choose a wallet on this phone
            </a>
          )}
          <button
            type="button"
            className={css("secondaryButton", "rike-secondary")}
            onClick={() => void flow.copyLink()}
          >
            {flow.copied ? "Copied" : "Copy link"}
          </button>
          {flow.isMobile && (
            <details>
              <summary>Show QR code</summary>
              {qr}
            </details>
          )}
          {flow.isMobile && !pairing.deepLink && !pairing.systemLink && (
            <p className="rike-hint">
              {wallet?.name} cannot be opened from here. Scan the code from another screen, or paste
              the link if your wallet accepts one.
            </p>
          )}
          <p className="rike-hint">Nothing happening? Check your wallet is on {flow.network}.</p>
          {wallet && wallet.id !== "walletconnect" && (
            <a className="rike-link" href={wallet.homePage} target="_blank" rel="noreferrer">
              Don’t have {wallet.name}? Get it
            </a>
          )}
        </div>
      )}

      {selecting && (appearance.enableWalletGuide ?? true) && (
        <p className="rike-guide">
          New to wallets?{" "}
          <button type="button" className="rike-link" onClick={() => setGuide(true)}>
            Get a wallet
          </button>
        </p>
      )}

      <footer className="rike-footer">
        {selecting && legal.length > 0 && (
          <p>
            By connecting you agree to the{" "}
            {legal.map(([label, url], index) => (
              <span key={label}>
                {index > 0 && " and "}
                <a href={url} target="_blank" rel="noreferrer">
                  {label.toLowerCase()}
                </a>
              </span>
            ))}
            .
          </p>
        )}
        <span className="rike-network">Stellar {flow.network}</span>
      </footer>
    </div>
  );
}
