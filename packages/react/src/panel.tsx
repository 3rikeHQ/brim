import type { ChainId } from "@3rike-connect/core";
import { wallets as registry } from "@3rike-connect/registry";
import { useId, useState, type ReactNode } from "react";
import { classFor, isListed, themeStyle, type Appearance, type Part } from "./appearance.js";
import { useContextValue } from "./context.js";
import { Head, Journey } from "./parts.js";
import { useConnectFlow, type FlowWallet } from "./flow.js";
import { useStyles } from "./styles.js";
import { Icon, WalletImage } from "./ui.js";

const VIA: Record<FlowWallet["via"], string> = {
  extension: "Browser extension",
  web: "Opens in a window",
  app: "Opens the app",
  qr: "Scan with your phone",
  none: "Not available here",
};

const TAG = { detected: "Detected", recent: "Recent" };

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
  const [showMore, setShowMore] = useState(false);
  const { pairing, wallet, step } = flow;
  const appName = context.sdk?.config.app.name ?? "This app";
  const browsing = guide && step === "select";
  const listing = step === "select" && !guide;

  const image = wallet && <WalletImage id={wallet.id} name={wallet.name} url={wallet.iconUrl} />;
  const legal = [
    ["Terms", appearance.termsConditionsUrl],
    ["Privacy policy", appearance.privacyPolicyUrl],
  ].filter((entry): entry is [string, string] => Boolean(entry[1]));

  // Only an extension can be "not installed". Anything else stays in the list, saying why not.
  const extensionOnly = (id: string) =>
    !registry.find((w) => w.id === id)?.transports.includes("walletconnect");
  const isMissing = (w: FlowWallet) => !w.available && !w.note && extensionOnly(w.id);
  const ready = flow.wallets?.filter((w) => !isMissing(w));
  const missing = flow.wallets?.filter(isMissing) ?? [];

  const link = (w: { id: string; name: string; homePage: string; iconUrl: string | null }) => (
    <li key={w.id}>
      <a
        className={css("wallet", "rike-wallet")}
        href={w.homePage}
        target="_blank"
        rel="noreferrer"
      >
        <WalletImage id={w.id} name={w.name} url={w.iconUrl} />
        <span className="rike-label">
          <span className="rike-name">{w.name}</span>
          <small>Get it from its website</small>
        </span>
        <span className="rike-end">
          <Icon name="out" />
        </span>
      </a>
    </li>
  );

  const title = flow.error
    ? "Not connected"
    : step === "pairing"
      ? flow.isMobile
        ? `Open ${wallet?.name}`
        : `Scan with ${wallet?.name}`
      : step === "connecting"
        ? `Waiting for ${wallet?.name}`
        : browsing
          ? "Get a wallet"
          : (appearance.title ?? appName);

  return (
    <div className={css("panel", "rike-panel")} style={themeStyle(appearance)}>
      <Head
        titleId={props.titleId ?? ownId}
        titleClass={css("title", "rike-title")}
        headerClass={css("header", "rike-header")}
        title={title}
        eyebrow={listing && !appearance.title ? "You’re connecting to" : undefined}
        network={flow.network}
        onBack={listing ? undefined : () => (guide ? setGuide(false) : flow.back())}
        backLabel="All wallets"
        onClose={props.onClose}
      >
        {step !== "select" ? (
          <Journey
            appName={appName}
            logo={appearance.logoUrl}
            state={flow.error ? "broken" : step === "connecting" ? "moving" : "waiting"}
          >
            {image}
          </Journey>
        ) : (
          appearance.logoUrl && <img className="rike-brand" src={appearance.logoUrl} alt="" />
        )}
      </Head>

      <div className="rike-content">
        {browsing && (
          <ul className={css("walletList", "rike-list")}>
            {registry
              .filter((w) => w.id !== "walletconnect" && isListed(appearance, w.id))
              .map((w) => link({ ...w, iconUrl: appearance.walletImages?.[w.id] ?? null }))}
          </ul>
        )}

        {listing && (
          <ul className={css("walletList", "rike-list rike-route")}>
            {flow.wallets === null && <li role="status">Looking for wallets…</li>}
            {ready?.map((w) => (
              <li key={w.id}>
                <button
                  type="button"
                  className={css("wallet", w.tag ? "rike-wallet rike-near" : "rike-wallet")}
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
                  </span>
                </button>
              </li>
            ))}
            {showMore && missing.map(link)}
          </ul>
        )}
        {listing && !showMore && missing.length > 0 && (
          <button type="button" className="rike-link rike-more" onClick={() => setShowMore(true)}>
            + {missing.length} more {missing.length === 1 ? "wallet" : "wallets"}
          </button>
        )}

        {flow.error && (
          <div className={css("error", "rike-body")}>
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
            <p role="status">Approve the request in {wallet?.name}.</p>
          </div>
        )}

        {step === "pairing" && pairing && (
          <div className="rike-body">
            {!flow.isMobile && (
              <Code src={pairing.qr} className={css("qr", "rike-qr")} icon={image} />
            )}
            {flow.guide && <p className="rike-hint">{flow.guide}</p>}
            <div className="rike-tear" aria-hidden="true" />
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
              className={
                flow.isMobile
                  ? css("secondaryButton", "rike-secondary")
                  : css("primaryButton", "rike-primary")
              }
              onClick={() => void flow.copyLink()}
            >
              {flow.copied ? "Copied" : "Copy link"}
            </button>
            {flow.isMobile && (
              <details>
                <summary>Show QR code</summary>
                <Code src={pairing.qr} className={css("qr", "rike-qr")} icon={image} />
              </details>
            )}
            {flow.isMobile && !pairing.deepLink && !pairing.systemLink && (
              <p className="rike-hint">
                {wallet?.name} cannot be opened from here. Scan the code from another screen, or
                paste the link if your wallet accepts one.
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

        {listing && (
          <footer className="rike-footer">
            {(appearance.enableWalletGuide ?? true) && (
              <p>
                New to wallets?{" "}
                <button type="button" className="rike-link" onClick={() => setGuide(true)}>
                  Get a wallet
                </button>
              </p>
            )}
            {legal.length > 0 && (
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
          </footer>
        )}
      </div>
    </div>
  );
}

function Code({ src, className, icon }: { src: string; className: string; icon: ReactNode }) {
  return (
    <div className="rike-qr-frame">
      <img className={className} src={src} alt="QR code to scan with your wallet" />
      <span className="rike-qr-centre">{icon}</span>
    </div>
  );
}
