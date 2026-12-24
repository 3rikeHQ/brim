import type { ChainId } from "@3rike-connect/core";
import { useState } from "react";
import { classFor, themeStyle } from "./appearance.js";
import { useContextValue } from "./context.js";
import { useActiveAccount } from "./provider.js";
import { useStyles } from "./styles.js";

const short = (address: string) => `${address.slice(0, 4)}…${address.slice(-4)}`;

/** "Connect wallet", then the connected account with copy and disconnect. */
export function ConnectButton({
  chainId,
  label = "Connect wallet",
  className,
}: {
  chainId?: ChainId;
  label?: string;
  className?: string;
}) {
  const { sdk, appearance, open } = useContextValue();
  const account = useActiveAccount(chainId);
  const [expanded, setExpanded] = useState(false);
  useStyles(appearance.unstyled);

  return (
    <div className="rike-account" style={themeStyle(appearance)}>
      <button
        type="button"
        className={[classFor(appearance, "button", "rike-button"), className]
          .filter(Boolean)
          .join(" ")}
        disabled={!sdk}
        aria-expanded={account ? expanded : undefined}
        onClick={() => (account ? setExpanded(!expanded) : open(chainId))}
      >
        {account ? short(account.address) : label}
      </button>
      {account && expanded && (
        <div className={classFor(appearance, "menu", "rike-menu")}>
          <button type="button" onClick={() => void navigator.clipboard.writeText(account.address)}>
            Copy address
          </button>
          <button
            type="button"
            onClick={() => {
              setExpanded(false);
              open(chainId);
            }}
          >
            Add another wallet
          </button>
          <button
            type="button"
            onClick={() => {
              setExpanded(false);
              void sdk?.client.disconnectWallet(account.connectionId);
            }}
          >
            Disconnect
          </button>
        </div>
      )}
    </div>
  );
}
