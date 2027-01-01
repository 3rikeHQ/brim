import { ConnectError, type ChainId, type ConnectClient } from "@usebrim/core";
import {
  buildPairingLink,
  detectMobilePlatform,
  detectWalletBrowser,
  wallets,
} from "@usebrim/registry";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { isListed } from "./appearance.js";
import { useContextValue } from "./context.js";
import { qrImage } from "./qr.js";

type Discovered = Awaited<ReturnType<ConnectClient["discoverWallets"]>>[number];

export type FlowWallet = {
  id: string;
  name: string;
  iconUrl: string | null;
  available: boolean;
  /** Why it cannot be chosen, when the reason is the network. */
  note: string | null;
  /** "detected": it injected itself into this page. "recent": used here last. */
  tag: "detected" | "recent" | null;
  /** Where to get it. */
  homePage: string;
  /** How choosing it would connect. */
  via: "extension" | "web" | "app" | "qr" | "none";
};

export type FlowPairing = {
  uri: string;
  /** An image URL. */
  qr: string;
  /** Opens the wallet app on this device, where a link format is known. */
  deepLink: string | null;
  /**
   * Android only: the phone offers its installed apps that accept WalletConnect.
   * The closest a website gets to knowing which wallets are there.
   */
  systemLink: string | null;
};

export type FlowError = {
  code: ConnectError["code"];
  /** Written for the person connecting. */
  message: string;
};

export type ConnectFlow = {
  chainId: ChainId;
  network: string;
  /** Null while looking. */
  wallets: FlowWallet[] | null;
  step: "select" | "connecting" | "pairing" | "error";
  wallet: FlowWallet | null;
  pairing: FlowPairing | null;
  error: FlowError | null;
  /** Wallet-specific instructions for scanning. */
  guide: string | null;
  isMobile: boolean;
  select: (walletId: string) => void;
  retry: () => void;
  /** Abandons the attempt and returns to the list. */
  back: () => void;
  copyLink: () => Promise<void>;
  copied: boolean;
};

const NETWORK: Record<string, string> = {
  "stellar:pubnet": "Mainnet",
  "stellar:testnet": "Testnet",
};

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

const RECENT = "brim:last-wallet";

/** Storage can be blocked or missing. Forgetting the last wallet is harmless. */
function recentWallet(value?: string): string | null {
  try {
    if (value) localStorage.setItem(RECENT, value);
    return localStorage.getItem(RECENT);
  } catch {
    return null;
  }
}

type Attempt = { walletId: string; pairing: FlowPairing | null; error: FlowError | null };

/** Everything needed to build your own connect screen. It renders nothing. */
export function useConnectFlow(
  options: { chainId?: ChainId; onConnected?: () => void } = {},
): ConnectFlow {
  const { sdk, chains, appearance } = useContextValue();
  const chainId = options.chainId ?? chains[0]!;
  const client = sdk?.client;
  const controller = useRef<AbortController | null>(null);
  const [found, setFound] = useState<Discovered[] | null>(null);
  const [attempt, setAttempt] = useState<Attempt | null>(null);
  const [copied, setCopied] = useState(false);
  const platform =
    typeof navigator === "undefined"
      ? null
      : detectMobilePlatform(navigator.userAgent, navigator.maxTouchPoints);
  const insideWallet =
    typeof navigator === "undefined" ? null : detectWalletBrowser(navigator.userAgent);

  useEffect(() => () => controller.current?.abort(), []);

  useEffect(() => {
    let live = true;
    void client?.discoverWallets({ chainId }).then((list) => live && setFound(list));
    return () => void (live = false);
  }, [client, chainId]);

  const list = useMemo(() => {
    if (!found) return null;
    const { featuredWalletIds = [], walletImages = {} } = appearance;
    const rank = (id: string) =>
      (featuredWalletIds.indexOf(id) + 1 || featuredWalletIds.length + 1) - 1;
    // Discovery leaves these out. Listing them says why, instead of hiding the wallet.
    const otherNetwork = wallets
      .filter((w) => !w.chains.includes(chainId))
      .map((w) => ({
        id: w.id,
        name: w.name,
        routes: [],
        note: `${w.chains.map((c) => NETWORK[c] ?? c).join(" or ")} only`,
      }));
    const recent = recentWallet();
    // Android lists the installed wallets itself, which a page cannot do.
    const chooser = platform === "android" && !insideWallet ? "walletconnect" : null;
    /** Last used first, then detected, then the rest, then what cannot be chosen. */
    const methods = appearance.loginMethods;
    const passkeyWeight = methods?.[0] === "wallet" ? 2.5 : -2;
    const offered = (id: string) => !methods || methods.includes("wallet") || id === "passkey";
    const weight = (w: FlowWallet) =>
      !w.available
        ? 3
        : w.id === "passkey"
          ? passkeyWeight
          : w.id === insideWallet
            ? -1
            : w.id === chooser
              ? -0.5
              : w.tag === "recent"
                ? 0
                : w.tag === "detected"
                  ? 1
                  : 2;
    return [...found.map((w) => ({ ...w, note: null })), ...otherNetwork]
      .filter((w) => offered(w.id) && isListed(appearance, w.id))
      .map((w): FlowWallet => {
        const known = wallets.find((entry) => entry.id === w.id);
        const direct = w.routes.some((r) => r.transport === "injected");
        // The passkey wallet is a web page, not something installed here.
        const web = known?.web || w.id === "passkey";
        const extension = direct && !web;
        const detected =
          w.id === insideWallet ||
          (extension &&
            w.routes.some((r) => r.transport === "injected" && r.availability === "available"));
        return {
          id: w.id,
          name:
            w.id === chooser
              ? "Wallet on this phone"
              : w.id === "passkey"
                ? "Face ID or fingerprint"
                : w.name,
          iconUrl: walletImages[w.id] ?? null,
          available: w.routes.length > 0,
          note: w.note,
          homePage: known?.homePage ?? "",
          tag: !w.routes.length ? null : detected ? "detected" : w.id === recent ? "recent" : null,
          via: !w.routes.length
            ? "none"
            : extension
              ? "extension"
              : direct
                ? "web"
                : platform
                  ? "app"
                  : "qr",
        };
      })
      .sort((a, b) => rank(a.id) - rank(b.id) || weight(a) - weight(b));
  }, [found, appearance, platform, insideWallet, chainId]);

  const back = useCallback(() => {
    controller.current?.abort();
    controller.current = null;
    setAttempt(null);
    setCopied(false);
  }, []);

  const { onConnected } = options;
  const qrColor = appearance.themeVariables?.["--brim-qr-color"];
  const select = useCallback(
    (walletId: string) => {
      if (!client) return;
      back();
      const current = (controller.current = new AbortController());
      /** Ignores anything from an attempt the user has left. */
      const update = (patch: Partial<Attempt>) => {
        if (controller.current !== current) return;
        setAttempt((value) => value && { ...value, ...patch });
      };
      const template = platform
        ? wallets.find((w) => w.id === walletId)?.mobile[platform]
        : undefined;
      setAttempt({ walletId, pairing: null, error: null });
      client
        .connectWallet({
          walletId,
          chains: [chainId],
          signal: current.signal,
          onPairingUri: (uri) => {
            if (controller.current !== current) return;
            const deepLink = template ? buildPairingLink(template, uri) : null;
            const systemLink = platform === "android" && uri.startsWith("wc:") ? uri : null;
            update({ pairing: { uri, qr: qrImage(uri, qrColor), deepLink, systemLink } });
            // The wallet is already chosen, so go there. A browser may refuse to open an app
            // this long after the tap, which is why the screen keeps a button.
            const target = deepLink ?? systemLink;
            if (target) window.open(target, "_self");
          },
        })
        .then(
          () => {
            if (controller.current !== current) return;
            recentWallet(walletId);
            setAttempt(null);
            onConnected?.();
          },
          (cause: unknown) => {
            const error =
              cause instanceof ConnectError
                ? cause
                : new ConnectError("UNKNOWN", "Connection failed", { cause });
            update({ pairing: null, error: { code: error.code, message: explain(error) } });
          },
        );
    },
    [client, chainId, platform, back, onConnected, qrColor],
  );

  const wallet = list?.find((w) => w.id === attempt?.walletId) ?? null;
  return {
    chainId,
    network: NETWORK[chainId] ?? chainId,
    wallets: list,
    step: !attempt
      ? "select"
      : attempt.error
        ? "error"
        : attempt.pairing
          ? "pairing"
          : "connecting",
    wallet,
    pairing: attempt?.pairing ?? null,
    error: attempt?.error ?? null,
    guide: wallets.find((w) => w.id === attempt?.walletId)?.guide ?? null,
    isMobile: platform !== null,
    select,
    retry: () => attempt && select(attempt.walletId),
    back,
    async copyLink() {
      if (!attempt?.pairing) return;
      await navigator.clipboard.writeText(attempt.pairing.uri);
      setCopied(true);
    },
    copied,
  };
}
