"use client";

import { useState, type FormEvent } from "react";
import { auth } from "../api";
import { Arrow, Problem } from "../ui";
import { Password } from "./password";

/** Asks for the address, then for the emailed code and a new password. */
export function ResetPassword({ onDone, onBack }: { onDone: () => void; onBack: () => void }) {
  // Set once a code has been asked for.
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setError("");
    try {
      await work();
    } catch (e) {
      setError((e as Error).message);
    }
    setBusy(false);
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    void run(async () => {
      if (!email) {
        const address = String(data.get("email"));
        await auth("email-otp/request-password-reset", "POST", { email: address });
        setEmail(address);
        return;
      }
      const otp = String(data.get("code")).replace(/\s/g, "");
      const password = String(data.get("password"));
      await auth("email-otp/reset-password", "POST", { email, otp, password });
      await auth("sign-in/email", "POST", { email, password });
      onDone();
    });
  };

  return (
    <div className="page mx-auto grid max-w-[400px] gap-8 pt-[7svh]">
      <h1 className="text-center !text-[3.25rem]">
        New <em>password.</em>
      </h1>
      <p className="text-center text-muted" role="status">
        {email ? (
          <>
            If <b className="text-ink">{email}</b> has an account, we sent it a 6-digit code. It
            works for 10 minutes.
          </>
        ) : (
          "Enter your email and we will send you a code."
        )}
      </p>
      <form method="post" className="grid gap-5" onSubmit={submit}>
        {email ? (
          <>
            <label className="field" key="code">
              <span className="label">Code</span>
              <input
                className="input"
                name="code"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={7}
                required
                autoFocus
              />
            </label>
            <Password name="password" label="New password" fresh />
          </>
        ) : (
          <label className="field" key="email">
            <span className="label">Email</span>
            <input className="input" name="email" type="email" autoComplete="email" required />
          </label>
        )}
        <Problem text={error} />
        <button className="btn go" disabled={busy}>
          {email ? "Set password" : "Send code"} <Arrow />
        </button>
      </form>
      <p className="text-center text-muted">
        <button className="textlink text-ink" onClick={onBack}>
          Back to sign in
        </button>
      </p>
    </div>
  );
}
