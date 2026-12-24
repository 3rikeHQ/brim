import type { ChainId } from "@3rike-connect/core";
import { useEffect, useId, useRef } from "react";
import { classFor, themeStyle } from "./appearance.js";
import { useContextValue } from "./context.js";
import { ConnectPanel } from "./panel.js";

export function ConnectModal({ chainId, onClose }: { chainId: ChainId; onClose: () => void }) {
  const { appearance } = useContextValue();
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const element = dialog.current!;
    // The native modal dialog traps focus and closes on Escape.
    if (typeof element.showModal === "function") element.showModal();
    else element.setAttribute("open", "");
  }, []);

  return (
    <dialog
      ref={dialog}
      className={classFor(appearance, "modal", "rike-modal")}
      style={themeStyle(appearance)}
      aria-labelledby={titleId}
      onClose={onClose}
    >
      <ConnectPanel chainId={chainId} titleId={titleId} onConnected={onClose} onClose={onClose} />
    </dialog>
  );
}
