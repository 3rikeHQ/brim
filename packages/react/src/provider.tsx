import { parseAccountId, type ChainId, type ClientState } from "@3rike-connect/core";
import {
  create3rikeConnect,
  type ConnectOptions,
  type WalletConnectStatus,
} from "@3rike-connect/sdk";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { ConnectModal } from "./modal.js";

type Sdk = Awaited<ReturnType<typeof create3rikeConnect>>;

type Context = {
  sdk: Sdk | null;
  error: Error | null;
  modal: { chainId: ChainId } | null;
  chains: ChainId[];
  open: (chainId?: ChainId) => void;
  close: () => void;
};

const ClientContext = createContext<Context | null>(null);

const EMPTY: ClientState = {
  ready: false,
  connections: [],
  activeAccounts: {},
  attempt: null,
  requests: {},
  error: null,
};

export type ConnectProviderProps = {
  /** Read once per combination of API, project and WalletConnect ID. */
  options: ConnectOptions;
  children: ReactNode;
};

export function ConnectProvider({ options, children }: ConnectProviderProps) {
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
    (chainId?: ChainId) => setModal({ chainId: chainId ?? options.chains[0]! }),
    [options.chains],
  );
  const close = useCallback(() => setModal(null), []);
  const value = useMemo(
    () => ({ ...loaded, modal, chains: options.chains, open, close }),
    [loaded, modal, options.chains, open, close],
  );

  return (
    <ClientContext.Provider value={value}>
      {children}
      {modal && loaded.sdk && (
        <ConnectModal client={loaded.sdk.client} chainId={modal.chainId} onClose={close} />
      )}
    </ClientContext.Provider>
  );
}

function useContextValue() {
  const value = useContext(ClientContext);
  if (!value) throw new Error("Wrap your app in <ConnectProvider>");
  return value;
}

function useClientState(sdk: Sdk | null): ClientState {
  const subscribe = useCallback(
    (listener: () => void) => sdk?.client.subscribe(listener) ?? (() => {}),
    [sdk],
  );
  return useSyncExternalStore(
    subscribe,
    () => sdk?.client.getState() ?? EMPTY,
    () => EMPTY,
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
  const { sdk, modal, open, close } = useContextValue();
  return { open, close, isOpen: modal !== null, isAvailable: sdk !== null };
}
