"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { Check } from "../ui";
import { WALLETS } from "./wallets";

export type Look = { accent: string; radius: number; mode: "dark" | "light" };

/** Where a connection has got to. */
type Stage = "list" | "asking" | "connected";

const LISTED = WALLETS.filter((w) => w.name !== "LOBSTR").slice(0, 5);

/** Black or white, whichever reads on the colour. */
export function inkOn(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.2 ? "#0a0a0a" : "#ffffff";
}

/** A picture of the SDK's popup that you can press. It never touches a real wallet. */
export function Popup({ look }: { look: Look }) {
  const [stage, setStage] = useState<Stage>("list");
  const [wallet, setWallet] = useState("");
  useEffect(() => {
    if (stage === "list") return;
    const timer = setTimeout(
      () => setStage(stage === "asking" ? "connected" : "list"),
      stage === "asking" ? 1700 : 2600,
    );
    return () => clearTimeout(timer);
  }, [stage]);
  const busy = stage !== "list";
  const style = {
    "--p-accent": look.accent,
    "--p-ink": inkOn(look.accent),
    "--p-r": `${look.radius}px`,
  } as CSSProperties;
  return (
    <div className={`popup ${look.mode}`} style={style} role="group" aria-label="Popup preview">
      <div className="popup-head">
        <span>{busy ? "Connecting to" : "Connect to"}</span>
        <strong>Your app</strong>
        <div className="popup-trip" data-stage={stage}>
          <span className="popup-tile">Y</span>
          <i />
          <span className="popup-tile">
            {stage === "connected" ? <Check /> : busy ? wallet[0] : "?"}
          </span>
        </div>
      </div>
      {busy ? (
        <div className="popup-wait" role="status">
          <strong>{stage === "connected" ? "Connected" : `Check ${wallet}`}</strong>
          <span>
            {stage === "connected"
              ? "Your app now has an account to work with."
              : "Approve the request in your wallet."}
          </span>
        </div>
      ) : (
        <ul className="popup-list">
          {LISTED.map((w) => (
            <li key={w.name}>
              <button
                type="button"
                onClick={() => {
                  setWallet(w.name);
                  setStage("asking");
                }}
              >
                <span className="popup-tile small">{w.name[0]}</span>
                <span className="grid text-left leading-tight">
                  <b>{w.name}</b>
                  <small>{w.how}</small>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
