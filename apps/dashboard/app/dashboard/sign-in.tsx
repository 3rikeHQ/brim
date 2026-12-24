"use client";

import { useState, type FormEvent } from "react";
import { api } from "../api";
import { Arrow, Problem } from "../ui";

/** Only shown once we know nobody is signed in, so it can read the address bar straight away. */
export function SignIn({ onDone }: { onDone: () => Promise<void> }) {
  const [creating, setCreating] = useState(() => location.hash === "#new");
  const [shown, setShown] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const { email, password } = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setError("");
    try {
      await api(`/api/auth/${creating ? "sign-up" : "sign-in"}/email`, "POST", {
        email,
        password,
        ...(creating ? { name: email } : {}),
      });
      await onDone();
    } catch (e) {
      setError((e as Error).message);
    }
    setBusy(false);
  };

  return (
    <div className="page mx-auto grid max-w-[400px] gap-8 pt-[7svh]" key={String(creating)}>
      <h1 className="text-center !text-[3.25rem]">
        {creating ? (
          <>
            Start <em>a project.</em>
          </>
        ) : (
          <>
            Welcome <em>back.</em>
          </>
        )}
      </h1>
      <form className="grid gap-5" onSubmit={(event) => void submit(event)}>
        <label className="field">
          <span className="label">Email</span>
          <input className="input" name="email" type="email" autoComplete="email" required />
        </label>
        <div className="field">
          <div className="flex items-baseline justify-between">
            <label className="label" htmlFor="password">
              Password
            </label>
            <button
              type="button"
              className="hint textlink"
              aria-pressed={shown}
              onClick={() => setShown(!shown)}
            >
              {shown ? "Hide" : "Show"}
            </button>
          </div>
          <input
            className="input"
            id="password"
            name="password"
            type={shown ? "text" : "password"}
            minLength={creating ? 12 : undefined}
            autoComplete={creating ? "new-password" : "current-password"}
            aria-describedby={creating ? "password-hint" : undefined}
            required
          />
          {creating && (
            <p className="hint" id="password-hint">
              At least 12 characters. There is no password reset yet, so save it somewhere safe.
            </p>
          )}
        </div>
        <Problem text={error} />
        <button className="btn go" disabled={busy}>
          {creating ? "Create account" : "Sign in"} <Arrow />
        </button>
      </form>
      <p className="text-center text-muted">
        {creating ? "Already have an account? " : "New here? "}
        <button
          className="textlink text-ink"
          onClick={() => {
            setCreating(!creating);
            setError("");
          }}
        >
          {creating ? "Sign in" : "Create an account"}
        </button>
      </p>
    </div>
  );
}
