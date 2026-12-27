import type { ReactNode } from "react";
import { Icon } from "./ui.js";

/** The shared heading for wallet selection, connection and account screens. */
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
  leading?: ReactNode;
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
        ) : null}
        <span className="brim-network">Stellar {props.network}</span>
        {props.onClose && (
          <button type="button" className="brim-close" onClick={props.onClose} aria-label="Close">
            <Icon name="close" />
          </button>
        )}
      </div>
      <div className="brim-heading">
        {props.leading}
        <div className="brim-heading-copy">
          {props.eyebrow && <p className="brim-eyebrow">{props.eyebrow}</p>}
          <h2 id={props.titleId} className={props.titleClass}>
            {props.title}
          </h2>
        </div>
      </div>
      {props.children}
    </header>
  );
}

/** Your app on one end, the wallet on the other, and the road between them. */
export function Journey(props: {
  appName: string;
  logo?: string;
  state: "idle" | "moving" | "waiting" | "broken";
  children?: ReactNode;
}) {
  return (
    <div className={`brim-journey brim-${props.state}`}>
      {props.logo ? (
        <img className="brim-image brim-brand" src={props.logo} alt="" />
      ) : (
        <span className="brim-image brim-app" aria-hidden="true">
          {props.appName.charAt(0)}
        </span>
      )}
      <span className="brim-road" aria-hidden="true">
        {props.state === "broken" && <Icon name="close" />}
      </span>
      {props.children ?? (
        <span className="brim-image brim-destination" aria-hidden="true">
          ?
        </span>
      )}
    </div>
  );
}

/** The line at the bottom of every screen of the wallet window. */
export function Brand() {
  return (
    <a className="brim-brand" href="https://brim.3rike.com" target="_blank" rel="noreferrer">
      Powered by
      <svg viewBox="5 1.5 24 29" width="11" height="13" fill="none" aria-hidden="true">
        <path d="M9.3 18.6h16a8 8 0 0 1-16 0Z" fill="light-dark(#e0a800, #ffc83a)" />
        <path
          d="M7.5 3.5v15.3a9.8 9.8 0 1 0 9.8-9.8c-2.6 0-4.9 1-6.6 2.6"
          stroke="currentColor"
          strokeWidth="3.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <strong>Brim</strong>
    </a>
  );
}
