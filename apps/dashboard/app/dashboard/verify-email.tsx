"use client";

import { useState, type FormEvent } from "react";
import { auth } from "../api";
import { Arrow, Problem } from "../ui";

/** The step after signing up: the code we emailed, before there is any session. */
export function VerifyEmail({
  email,
  password,
  onDone,
  onBack,
}: {
  email: string;
  password: string;
  onDone: () => void;
  onBack: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);

  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setError("");
    setSent(false);
    try {
      await work();
    } catch (e) {
      setError((e as Error).message);
    }
    setBusy(false);
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const otp = String(new FormData(event.currentTarget).get("code")).replace(/\s/g, "");
    void run(async () => {
      await auth("email-otp/verify-email", "POST", { email, otp, password });
      onDone();
    });
  };

  const resend = () =>
    void run(async () => {
      await auth("email-otp/send-verification-otp", "POST", { email, type: "email-verification" });
      setSent(true);
    });

  return (
    <div className="page mx-auto grid max-w-[400px] gap-8 pt-[7svh]">
      <h1 className="text-center !text-[3.25rem]">
        Check <em>your email.</em>
      </h1>
      <p className="text-center text-muted">
        We sent a 6-digit code to <b className="text-ink">{email}</b>. It works for 10 minutes.
      </p>
      <form method="post" className="grid gap-5" onSubmit={submit}>
        <label className="field">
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
        <Problem text={error} />
        <button className="btn go" disabled={busy}>
          Verify <Arrow />
        </button>
      </form>
      <p className="text-center text-muted" role="status">
        {sent ? "Sent. Check your spam folder too. " : "Nothing arrived? "}
        <button className="textlink text-ink" disabled={busy} onClick={resend}>
          Send it again
        </button>
      </p>
      <p className="text-center text-muted">
        <button className="textlink text-ink" onClick={onBack}>
          Use a different email
        </button>
      </p>
    </div>
  );
}
