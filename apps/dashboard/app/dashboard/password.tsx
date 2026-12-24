"use client";

import { useState } from "react";

export const MIN_PASSWORD = 12;

/** A password field you can look into. `fresh` is for one that is being chosen. */
export function Password({
  name,
  label,
  fresh = false,
  hint,
}: {
  name: string;
  label: string;
  fresh?: boolean;
  hint?: string;
}) {
  const [shown, setShown] = useState(false);
  return (
    <div className="field">
      <div className="flex items-baseline justify-between">
        <label className="label" htmlFor={name}>
          {label}
        </label>
        <button
          type="button"
          className="hint textlink"
          aria-pressed={shown}
          aria-label={`Show ${label.toLowerCase()}`}
          onClick={() => setShown(!shown)}
        >
          {shown ? "Hide" : "Show"}
        </button>
      </div>
      <input
        className="input"
        id={name}
        name={name}
        type={shown ? "text" : "password"}
        minLength={fresh ? MIN_PASSWORD : undefined}
        autoComplete={fresh ? "new-password" : "current-password"}
        aria-describedby={hint ? `${name}-hint` : undefined}
        required
      />
      {hint && (
        <p className="hint" id={`${name}-hint`}>
          {hint}
        </p>
      )}
    </div>
  );
}
