import type { ChainId } from "@3rike-connect/core";
import { classFor, themeStyle } from "./appearance.js";
import { useContextValue } from "./context.js";
import { useActiveAccount } from "./provider.js";
import { useStyles } from "./styles.js";
import { Avatar, shortAddress } from "./ui.js";

/** "Connect wallet", then the connected account, which opens the account popup. */
export function ConnectButton({
  chainId,
  label = "Connect wallet",
  className,
}: {
  chainId?: ChainId;
  label?: string;
  className?: string;
}) {
  const { sdk, appearance, open, openAccount } = useContextValue();
  const account = useActiveAccount(chainId);
  useStyles(appearance.unstyled);

  return (
    <div className="rike-account" style={themeStyle(appearance)}>
      <button
        type="button"
        className={[
          classFor(appearance, "button", account ? "rike-button rike-connected" : "rike-button"),
          className,
        ]
          .filter(Boolean)
          .join(" ")}
        disabled={!sdk}
        aria-haspopup="dialog"
        onClick={() => (account ? openAccount(chainId) : open(chainId))}
      >
        {account && <Avatar address={account.address} />}
        {account ? shortAddress(account.address) : label}
      </button>
    </div>
  );
}
