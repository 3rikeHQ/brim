import type { ChainId } from "@usebrim/core";
import type { ReactNode } from "react";
import { ConnectButton } from "./button.js";
import { useActiveAccount, useBrim } from "./provider.js";

/** "Login", then the signed-in account, which opens the account popup. */
export function LoginButton(props: { chainId?: ChainId; label?: string; className?: string }) {
  return <ConnectButton label="Login" {...props} />;
}

/** Its children, once someone has signed in. */
export function SignedIn({ chainId, children }: { chainId?: ChainId; children: ReactNode }) {
  return useActiveAccount(chainId) ? <>{children}</> : null;
}

/** Its children, once it is known that nobody is signed in. Nothing while loading. */
export function SignedOut({ chainId, children }: { chainId?: ChainId; children: ReactNode }) {
  const account = useActiveAccount(chainId);
  const { status } = useBrim();
  return status === "ready" && !account ? <>{children}</> : null;
}
