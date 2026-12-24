import { parseAccountId, type ChainId } from "@3rike-connect/core";
import {
  create3rikeConnect,
  type ConnectOptions,
  type WalletConnectStatus,
} from "@3rike-connect/sdk";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Appearance } from "./appearance.js";
import {
  ClientContext,
  useClientState,
  useContextValue,
  type Context,
  type Sdk,
} from "./context.js";
import { ConnectModal } from "./modal.js";

const DEFAULT_APPEARANCE: Appearance = {};

export type ConnectProviderProps = {
  /** Read once per combination of API, project and WalletConnect ID. */
  options: ConnectOptions;
  /** How the built-in UI looks. */
  appearance?: Appearance;
  children: ReactNode;
};

export function ConnectProvider({
  options,
  appearance = DEFAULT_APPEARANCE,
  children,
}: ConnectProviderProps) {
  const [loaded, setLoaded] = useState<{ sdk: Sdk | null; error: Error | null }>({
    sdk: null,
    error: null,
  });
  const [modal, setModal] = useState<Context["modal"]>(null);
  const key = JSON.stringify([
    options.apiUrl,
    options.projectId,
    options.walletConnectProjectId ?? null,
  ]);
  // Strict mode runs effects twice; one client must still be created.
  const created = useRef<{ key: string; sdk: Promise<Sdk> } | null>(null);

  useEffect(() => {
    let live = true;
    if (created.current?.key !== key) {
      created.current = { key, sdk: create3rikeConnect(options) };
    }
    setLoaded({ sdk: null, error: null });
    created.current.sdk.then(
      (sdk) => {
        if (!live) return;
        setLoaded({ sdk, error: null });
        sdk.client.initialize().catch((error: Error) => live && setLoaded({ sdk, error }));
      },
      (error: Error) => live && setLoaded({ sdk: null, error }),
    );
    return () => void (live = false);
    // `options` is usually a new object every render; `key` holds what matters.
  }, [key]);

  const open = useCallback(
    (chainId?: ChainId) => setModal({ chainId: chainId ?? options.chains[0]!, view: "connect" }),
    [options.chains],
  );
  const openAccount = useCallback(
    (chainId?: ChainId) => setModal({ chainId: chainId ?? options.chains[0]!, view: "account" }),
    [options.chains],
  );
  const close = useCallback(() => setModal(null), []);
  const value = useMemo(
    () => ({ ...loaded, modal, appearance, chains: options.chains, open, openAccount, close }),
    [loaded, modal, appearance, options.chains, open, openAccount, close],
  );

  return (
    <ClientContext.Provider value={value}>
      {children}
      {modal && loaded.sdk && (
        <ConnectModal chainId={modal.chainId} view={modal.view} onClose={close} />
      )}
    </ClientContext.Provider>
  );
}

export function use3rikeConnect() {
  const { sdk, error } = useContextValue();
  const state = useClientState(sdk);
  return {
    /** "loading" covers fetching project settings and restoring sessions. */
    status: error ? ("error" as const) : state.ready ? ("ready" as const) : ("loading" as const),
    error,
    client: sdk?.client ?? null,
    runDiagnostics: sdk?.runDiagnostics ?? null,
    refreshConfiguration: sdk?.refreshConfiguration ?? null,
    state,
  };
}

export function useConnections() {
  return useClientState(useContextValue().sdk).connections;
}

/** The selected account for a chain, captured as a full signing target. */
export function useActiveAccount(chainId?: ChainId) {
  const { sdk, chains } = useContextValue();
  const chain = chainId ?? chains[0]!;
  const ref = useClientState(sdk).activeAccounts[chain];
  return useMemo(
    () =>
      ref ? { ...ref, chainId: chain, address: parseAccountId(ref.accountId)!.address } : null,
    [ref, chain],
  );
}

/** Null until project settings have loaded. */
export function useTransportStatus(): WalletConnectStatus | null {
  const { sdk } = useContextValue();
  const [status, setStatus] = useState<WalletConnectStatus | null>(null);
  useEffect(() => {
    if (!sdk) return setStatus(null);
    const update = () => setStatus(sdk.getTransportStatus());
    update();
    return sdk.subscribeTransportStatus(update);
  }, [sdk]);
  return status;
}

export function useConnectModal() {
  const { sdk, modal, open, openAccount, close } = useContextValue();
  return { open, openAccount, close, isOpen: modal !== null, isAvailable: sdk !== null };
}
