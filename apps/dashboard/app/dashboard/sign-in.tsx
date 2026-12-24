"use client";

import { useEffect, useState, type FormEvent } from "react";
import { auth } from "../api";
import { Arrow, Problem } from "../ui";
import { MIN_PASSWORD, Password } from "./password";

export function SignIn({ onDone }: { onDone: () => void }) {
  const [creating, setCreating] = useState(false);
  // Stays off until the page is running: before that a click would submit the plain form.
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");

  // Only the browser can see the address after "#".
  useEffect(() => {
    setCreating(location.hash === "#new");
    setBusy(false);
  }, []);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const { email, password } = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setError("");
    try {
      await auth(`${creating ? "sign-up" : "sign-in"}/email`, "POST", {
        email,
        password,
        ...(creating ? { name: email } : {}),
      });
      onDone();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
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
      <form method="post" className="grid gap-5" onSubmit={(event) => void submit(event)}>
        <label className="field">
          <span className="label">Email</span>
          <input className="input" name="email" type="email" autoComplete="email" required />
        </label>
        <Password
          name="password"
          label="Password"
          fresh={creating}
          hint={
            creating
              ? `At least ${MIN_PASSWORD} characters. You cannot reset a forgotten one yet, so save it somewhere safe.`
              : undefined
          }
        />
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
