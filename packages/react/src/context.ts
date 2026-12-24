import type { ChainId, ClientState } from "@3rike-connect/core";
import type { create3rikeConnect } from "@3rike-connect/sdk";
import { createContext, useCallback, useContext, useSyncExternalStore } from "react";
import type { Appearance } from "./appearance.js";

export type Sdk = Awaited<ReturnType<typeof create3rikeConnect>>;

export type Context = {
  sdk: Sdk | null;
  error: Error | null;
  modal: { chainId: ChainId; view: "connect" | "account" } | null;
  chains: ChainId[];
  appearance: Appearance;
  open: (chainId?: ChainId) => void;
  openAccount: (chainId?: ChainId) => void;
  close: () => void;
};

export const ClientContext = createContext<Context | null>(null);

export function useContextValue() {
  const value = useContext(ClientContext);
  if (!value) throw new Error("Wrap your app in <ConnectProvider>");
  return value;
}

const EMPTY: ClientState = {
  ready: false,
  connections: [],
  activeAccounts: {},
  attempt: null,
  requests: {},
  error: null,
};

export function useClientState(sdk: Sdk | null): ClientState {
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
