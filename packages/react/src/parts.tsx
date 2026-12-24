import type { ReactNode } from "react";
import { Icon } from "./ui.js";

/** The coloured block at the top of every screen. On wide popups it sits to the side. */
export function Head(props: {
  titleId: string;
  titleClass: string;
  headerClass: string;
  title: ReactNode;
  eyebrow?: ReactNode;
  network: string;
  onBack?: () => void;
  backLabel?: string;
  onClose?: () => void;
  children?: ReactNode;
}) {
  return (
    <header className={props.headerClass}>
      <div className="brim-bar">
        {props.onBack ? (
          <button
            type="button"
            className="brim-back"
            onClick={props.onBack}
            aria-label="Back to wallets"
          >
            <Icon name="back" />
            {props.backLabel}
          </button>
        ) : (
          <span />
        )}
        {props.onClose && (
          <button type="button" className="brim-close" onClick={props.onClose} aria-label="Close">
            <Icon name="close" />
          </button>
        )}
      </div>
      {props.eyebrow && <p className="brim-eyebrow">{props.eyebrow}</p>}
      {props.children}
      <h2 id={props.titleId} className={props.titleClass}>
        {props.title}
      </h2>
      <span className="brim-network">Stellar {props.network}</span>
    </header>
  );
}

/** Your app on one end, the wallet on the other, and the road between them. */
export function Journey(props: {
  appName: string;
  logo?: string;
  state: "moving" | "waiting" | "broken";
  children: ReactNode;
}) {
  return (
    <div className={`brim-journey brim-${props.state}`}>
      {props.logo ? (
        <img className="brim-image" src={props.logo} alt="" />
      ) : (
        <span className="brim-image brim-app" aria-hidden="true">
          {props.appName.charAt(0)}
        </span>
      )}
      <span className="brim-road" aria-hidden="true">
        {props.state === "broken" && <Icon name="close" />}
      </span>
      {props.children}
    </div>
  );
}
