import {
  namespaceOf,
  parseAccountId,
  ConnectError,
  type ChainAdapter,
  type ChainId,
  type Operation,
  type Scope,
} from "@3rike-connect/core";
import type { SessionTypes } from "@walletconnect/types";

type Namespaces = Record<string, { chains: string[]; methods: string[]; events: string[] }>;

/**
 * Sign Client 2.26 moves `requiredNamespaces` into `optionalNamespaces`, so a
 * proposal cannot enforce anything. Everything is checked after approval.
 */
export function buildProposal(chains: ChainId[], adapters: ChainAdapter[]) {
  const optionalNamespaces: Namespaces = {};
  for (const chainId of chains) {
    const namespace = namespaceOf(chainId);
    const adapter = adapters.find((a) => a.namespace === namespace);
    if (!adapter?.isChain(chainId)) {
      throw new ConnectError("UNSUPPORTED_CHAIN", `No adapter for ${chainId}`);
    }
    optionalNamespaces[namespace] ??= {
      chains: [],
      methods: Object.values(adapter.remote).map((codec) => codec.method),
      events: [],
    };
    optionalNamespaces[namespace].chains.push(chainId);
  }
  return { optionalNamespaces };
}

/** The scopes the wallet actually approved, limited to the chains we asked for. */
export function readScopes(
  session: Pick<SessionTypes.Struct, "namespaces">,
  chains: ChainId[],
  adapters: ChainAdapter[],
): Scope[] {
  return chains.flatMap((chainId) => {
    const adapter = adapters.find((a) => a.namespace === namespaceOf(chainId));
    if (!adapter) return [];
    const accounts = new Set<Scope["accounts"][number]>();
    const methods = new Set<string>();
    // Namespaces may be keyed by namespace ("stellar") or by chain ("stellar:testnet").
    for (const key of [namespaceOf(chainId), chainId]) {
      const namespace = session.namespaces[key];
      const own = namespace?.accounts.filter((a) => parseAccountId(a)?.chainId === chainId) ?? [];
      if (!namespace || !own.length) continue;
      own.forEach((a) => accounts.add(a as Scope["accounts"][number]));
      namespace.methods.forEach((m) => methods.add(m));
    }
    const operations = (Object.keys(adapter.remote) as Operation[]).filter((operation) =>
      methods.has(adapter.remote[operation]!.method),
    );
    return accounts.size && operations.length
      ? [{ chainId, accounts: [...accounts], operations }]
      : [];
  });
}
