import type { ChainId } from "@3rike-connect/core";
import { useEffect, useState } from "react";

const HORIZON: Record<string, string> = {
  "stellar:pubnet": "https://horizon.stellar.org",
  "stellar:testnet": "https://horizon-testnet.stellar.org",
};

/**
 * The account's XLM, read from Stellar's public Horizon server. Null while loading
 * or when it cannot be read: a guess is never shown.
 */
export function useXlmBalance(address: string | undefined, chainId: ChainId, enabled = true) {
  const [balance, setBalance] = useState<string | null>(null);
  useEffect(() => {
    setBalance(null);
    const server = HORIZON[chainId];
    if (!enabled || !address || !server) return;
    const controller = new AbortController();
    void fetch(`${server}/accounts/${address}`, { signal: controller.signal })
      .then(async (response) => {
        if (response.status === 404) return setBalance("Not funded yet");
        if (!response.ok) return;
        const account = (await response.json()) as {
          balances: { asset_type: string; balance: string }[];
        };
        const native = account.balances.find((b) => b.asset_type === "native");
        if (native) {
          const amount = Number(native.balance);
          setBalance(`${amount.toLocaleString("en-US", { maximumFractionDigits: 4 })} XLM`);
        }
      })
      .catch(() => {});
    return () => controller.abort();
  }, [address, chainId, enabled]);
  return balance;
}
