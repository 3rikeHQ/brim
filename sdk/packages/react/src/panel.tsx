import type { ChainId } from "@usebrim/core";
import { wallets as registry } from "@usebrim/registry";
import { useId, useState, type ReactNode } from "react";
import { classFor, isListed, themeStyle, type Appearance, type Part } from "./appearance.js";
import { useContextValue } from "./context.js";
import { Brand, Head, Journey } from "./parts.js";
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

/** Shown first when the developer names none. The rest are under "More wallets". */
const TOP = ["passkey", "varial", "lobstr", "xbull", "walletconnect"];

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
  const [showAll, setShowAll] = useState(false);
  const [query, setQuery] = useState("");
  const { pairing, wallet, step } = flow;
  const appName = context.sdk?.config.app.name ?? "This app";
  const browsing = guide && step === "select";
  const listing = step === "select" && !guide;
  const searching = listing && showAll;

  const image = wallet && <WalletImage id={wallet.id} name={wallet.name} url={wallet.iconUrl} />;
  const legal = [
    ["Terms", appearance.termsConditionsUrl],
    ["Privacy policy", appearance.privacyPolicyUrl],
  ].filter((entry): entry is [string, string] => Boolean(entry[1]));

  // Only an extension can be "not installed". Anything else stays in the list, saying why not.
  const extensionOnly = (id: string) =>
    !registry.find((w) => w.id === id)?.transports.includes("walletconnect");
  const isMissing = (w: FlowWallet) => !w.available && !w.note && extensionOnly(w.id);
  // Whatever the developer chose, a wallet that is here or was used before is never hidden.
  const top = appearance.featuredWalletIds?.length ? appearance.featuredWalletIds : TOP;
  const first =
    flow.wallets?.filter((w) => top.includes(w.id) || w.id === "passkey" || w.tag) ?? [];
  const more = (flow.wallets?.length ?? 0) - first.length;
  const wanted = query.trim().toLowerCase();
  const matches = (w: FlowWallet) =>
    [w.name, ...(registry.find((entry) => entry.id === w.id)?.aliases ?? [])].some((name) =>
      name.toLowerCase().includes(wanted),
    );
  const shown = searching ? (flow.wallets?.filter(matches) ?? []) : first;
  // What can be chosen comes before what has to be installed.
  const rows = [...shown.filter((w) => !isMissing(w)), ...shown.filter(isMissing)];

  const link = (w: { id: string; name: string; homePage: string; iconUrl: string | null }) => (
    <li key={w.id}>
      <a
        className={css("wallet", "brim-wallet")}
        href={w.homePage}
        target="_blank"
        rel="noreferrer"
      >
        <WalletImage id={w.id} name={w.name} url={w.iconUrl} />
        <span className="brim-label">
          <span className="brim-name">{w.name}</span>
          <small>{searching ? "Get it" : "Get it from its website"}</small>
        </span>
        <span className="brim-end">
          <Icon name="out" />
        </span>
      </a>
    </li>
  );

  const title = flow.error
    ? "Not connected"
    : step === "pairing"
      ? flow.isMobile
        ? pairing?.systemLink && !pairing.deepLink
          ? "Choose your wallet"
          : `Open ${wallet?.name}`
        : `Scan with ${wallet?.name}`
      : step === "connecting"
        ? `Waiting for ${wallet?.name}`
        : browsing
          ? "Get a wallet"
          : searching
            ? "All wallets"
            : (appearance.title ?? appName);

  return (
    <div className={css("panel", "brim-panel")} style={themeStyle(appearance)}>
      <Head
        titleId={props.titleId ?? ownId}
        titleClass={css("title", "brim-title")}
        headerClass={css("header", "brim-header")}
        title={title}
        eyebrow={listing && !searching && !appearance.title ? "Connect to" : undefined}
        network={flow.network}
        onBack={
          searching
            ? () => (setShowAll(false), setQuery(""))
            : listing
              ? undefined
              : () => (guide ? setGuide(false) : flow.back())
        }
        backLabel={searching ? "Back" : "All wallets"}
        onClose={props.onClose}
      >
        {/* A desktop QR code already carries the wallet's icon. */}
        {!browsing && !searching && !(step === "pairing" && !flow.isMobile && !flow.error) && (
          <Journey
            appName={appName}
            logo={appearance.logoUrl}
            state={
              flow.error
                ? "broken"
                : step === "connecting"
                  ? "moving"
                  : step === "pairing"
                    ? "waiting"
                    : "idle"
            }
          >
            {image}
          </Journey>
        )}
      </Head>

      <div className="brim-content">
        {browsing && (
          <ul className={css("walletList", "brim-list")}>
            {registry
              .filter((w) => w.id !== "walletconnect" && isListed(appearance, w.id))
              .map((w) => link({ ...w, iconUrl: appearance.walletImages?.[w.id] ?? null }))}
          </ul>
        )}

        {searching && (
          <input
            type="search"
            className={css("search", "brim-search")}
            placeholder="Search wallets"
            aria-label="Search wallets"
            autoComplete="off"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        )}

        {listing && (
          <ul className={css("walletList", searching ? "brim-list brim-grid" : "brim-list")}>
            {flow.wallets === null && <li role="status">Looking for wallets…</li>}
            {flow.wallets?.length === 0 && (
              <li role="status">No wallets available on this network.</li>
            )}
            {searching && rows.length === 0 && <li role="status">No wallet by that name.</li>}
            {rows.map((w) =>
              isMissing(w) ? (
                link(w)
              ) : (
                <li key={w.id}>
                  <button
                    type="button"
                    className={css("wallet", w.tag ? "brim-wallet brim-near" : "brim-wallet")}
                    disabled={!w.available}
                    onClick={() => flow.select(w.id)}
                  >
                    <WalletImage id={w.id} name={w.name} url={w.iconUrl} />
                    <span className="brim-label">
                      <span className="brim-name">{w.name}</span>
                      {/* A tile has no room to say how each one connects. */}
                      {(w.note || !searching) && (
                        <small>
                          {w.note ?? (w.id === "passkey" ? "No wallet needed" : VIA[w.via])}
                        </small>
                      )}
                    </span>
                    <span className="brim-end">
                      {w.tag && <span className="brim-tag">{TAG[w.tag]}</span>}
                      {w.available && <Icon name="next" />}
                    </span>
                  </button>
                </li>
              ),
            )}
          </ul>
        )}
        {listing && !showAll && more > 0 && (
          <button type="button" className="brim-link brim-more" onClick={() => setShowAll(true)}>
            More wallets ({more})
          </button>
        )}

        {flow.error && (
          <div className={css("error", "brim-body")}>
            <p role="alert">{flow.error.message}</p>
            <small>{flow.error.code}</small>
            <button
              type="button"
              className={css("primaryButton", "brim-primary")}
              onClick={flow.retry}
            >
              Try again
            </button>
          </div>
        )}

        {step === "connecting" && (
          <div className="brim-body">
            <p role="status">
              {wallet?.id === "passkey"
                ? "Finish in the Brim wallet."
                : `Approve the request in ${wallet?.name}.`}
            </p>
          </div>
        )}

        {step === "pairing" && pairing && (
          <div className="brim-body">
            {!flow.isMobile && (
              <Code src={pairing.qr} className={css("qr", "brim-qr")} icon={image} />
            )}
            {pairing.deepLink ? (
              <p className="brim-hint">Approve in {wallet?.name}, then come back here.</p>
            ) : (
              flow.guide && <p className="brim-hint">{flow.guide}</p>
            )}
            {pairing.deepLink && (
              <a className={css("primaryButton", "brim-primary")} href={pairing.deepLink}>
                Open {wallet?.name}
              </a>
            )}
            {pairing.systemLink && !pairing.deepLink && (
              <a className={css("primaryButton", "brim-primary")} href={pairing.systemLink}>
                Choose a wallet on this phone
              </a>
            )}
            <button
              type="button"
              className={
                flow.isMobile
                  ? css("secondaryButton", "brim-secondary")
                  : css("primaryButton", "brim-primary")
              }
              onClick={() => void flow.copyLink()}
            >
              {flow.copied ? "Copied" : "Copy link"}
            </button>
            {flow.isMobile && (
              <details>
                <summary>Show QR code</summary>
                <Code src={pairing.qr} className={css("qr", "brim-qr")} icon={image} />
              </details>
            )}
            {pairing.deepLink && flow.guide && (
              <p className="brim-hint">Not opening? {flow.guide}</p>
            )}
            {flow.isMobile && !pairing.deepLink && !pairing.systemLink && (
              <p className="brim-hint">
                {wallet?.name} cannot be opened from here. Scan the code from another screen, or
                paste the link if your wallet accepts one.
              </p>
            )}
            <p className="brim-hint">Nothing happening? Check your wallet is on {flow.network}.</p>
            {wallet && wallet.id !== "walletconnect" && (
              <a className="brim-link" href={wallet.homePage} target="_blank" rel="noreferrer">
                Don’t have {wallet.name}? Get it
              </a>
            )}
          </div>
        )}

        {!searching && (listing || appearance.enableDiagnosticLogs) && (
          <footer className="brim-footer">
            {listing &&
              (appearance.enableWalletGuide ?? true) &&
              (appearance.loginMethods?.includes("wallet") ?? true) && (
                <p>
                  New to wallets?{" "}
                  <button type="button" className="brim-link" onClick={() => setGuide(true)}>
                    Get a wallet
                  </button>
                </p>
              )}
            {listing && legal.length > 0 && (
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
            {appearance.enableDiagnosticLogs && <DiagnosticLogs />}
          </footer>
        )}
        <Brand />
      </div>
    </div>
  );
}

function DiagnosticLogs() {
  const { sdk } = useContextValue();
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState("");
  const entries = sdk?.getDiagnosticLogs() ?? [];

  return (
    <details className="brim-logs">
      <summary>Connection logs</summary>
      {entries.length === 0 ? (
        <p>Try connecting a wallet to create a log.</p>
      ) : (
        <>
          <p>Review the entries before sharing them with this app’s support team.</p>
          <ul aria-label="Log entries">
            {entries.map(({ at, wallet, code }, index) => (
              <li key={`${at}:${index}`}>
                {wallet && `${wallet} · `}
                {code}
              </li>
            ))}
          </ul>
          <button
            type="button"
            className="brim-link"
            disabled={sending}
            onClick={async () => {
              if (!sdk || sending) return;
              setSending(true);
              setFeedback("");
              try {
                const { id } = await sdk.submitDiagnosticLogs(entries);
                setFeedback(`Report sent. ID ${id}`);
              } catch {
                setFeedback("Could not send the report. Try again.");
              } finally {
                setSending(false);
              }
            }}
          >
            {sending ? "Sending logs" : "Send logs"}
          </button>
          {feedback && <p role="status">{feedback}</p>}
        </>
      )}
    </details>
  );
}

function Code({ src, className, icon }: { src: string; className: string; icon: ReactNode }) {
  return (
    <div className="brim-qr-frame">
      <img className={className} src={src} alt="QR code to scan with your wallet" />
      <span className="brim-qr-centre">{icon}</span>
    </div>
  );
}
