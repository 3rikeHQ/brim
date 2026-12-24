import type { ChainId } from "@usebrim/core";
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
    <div className="brim-account" style={themeStyle(appearance)}>
      <button
        type="button"
        className={[
          classFor(appearance, "button", account ? "brim-button brim-connected" : "brim-button"),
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
