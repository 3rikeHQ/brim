"use client";

import { useEffect, useState } from "react";
import { Check, Slide } from "../ui";
import { useSeen } from "./motion";

const CHECKS = [
  ["It is the same transaction", "Nothing in it changed on the way through the wallet."],
  ["Earlier signatures are still there", "A co-signer’s work is never dropped."],
  ["The right account signed it", "On the network you asked for, and the signature is valid."],
] as const;

/** Runs a transaction through the SDK's three checks, or lets you change it and see it refused. */
export function Inspection() {
  const [ref, seen] = useSeen<HTMLDivElement>("0px 0px -35% 0px");
  const [changed, setChanged] = useState(false);
  // How many checks have finished. A changed transaction fails the first and stops there.
  const [step, setStep] = useState(0);
  const last = changed ? 1 : CHECKS.length;
  useEffect(() => {
    if (!seen || step > last) return;
    const timer = setTimeout(() => setStep((s) => s + 1), step === 0 ? 750 : 620);
    return () => clearTimeout(timer);
  }, [seen, step, last]);
  const finished = step > last;

  return (
    <div ref={ref} className="inspection">
      <Slide className="seg justify-self-start" role="group" aria-label="What the wallet returns">
        {[false, true].map((value) => (
          <button
            key={String(value)}
            aria-pressed={changed === value}
            onClick={() => {
              setChanged(value);
              setStep(0);
            }}
          >
            {value ? "Changed on the way" : "Untouched"}
          </button>
        ))}
      </Slide>
      <dl>
        <div>
          <dt>Your app asked for</dt>
          <dd>Pay 25 XLM</dd>
        </div>
        <div>
          <dt>The wallet returned</dt>
          <dd>
            Pay <span key={String(changed)}>{changed ? "2,500" : "25"}</span> XLM, signed
          </dd>
        </div>
      </dl>
      <ol className="checks">
        {CHECKS.map(([title, detail], i) => {
          const failed = changed && i === 0 && step > 0;
          const state = failed ? "failed" : !changed && step > i ? "passed" : undefined;
          return (
            <li key={title} data-state={state}>
              <i>
                {state === "passed" && <Check />}
                {failed && (
                  <svg viewBox="0 0 16 16" fill="none" aria-hidden="true">
                    <path d="m4.5 4.5 7 7M11.5 4.5l-7 7" stroke="currentColor" strokeWidth="1.9" />
                  </svg>
                )}
              </i>
              <span>
                <b>{title}</b>
                <small>{detail}</small>
              </span>
            </li>
          );
        })}
      </ol>
      <p
        className="verdict"
        data-state={finished ? (changed ? "failed" : "passed") : undefined}
        role="status"
      >
        {!finished && "Checking"}
        {finished && !changed && "Passed to your app"}
        {finished && changed && "Refused: Wallet changed the transaction payload"}
      </p>
    </div>
  );
}
