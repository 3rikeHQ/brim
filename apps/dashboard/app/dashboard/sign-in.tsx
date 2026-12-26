"use client";

import { useEffect, useState, type FormEvent } from "react";
import { auth, RequestError } from "../api";
import { Arrow, Problem } from "../ui";
import { MIN_PASSWORD, Password } from "./password";
import { ResetPassword } from "./reset-password";
import { VerifyEmail } from "./verify-email";

/** What Google sends us back with, in words. */
function returned(code: string) {
  if (code === "account_not_linked") {
    return "This email has an account that was never confirmed. Use “Forgot your password?” to claim it, then try Google again.";
  }
  return code === "access_denied"
    ? "Google sign-in was canceled."
    : "Google sign-in did not finish. Try again.";
}

export function SignIn({ google, onDone }: { google?: boolean; onDone: () => void }) {
  const [creating, setCreating] = useState(false);
  // Stays off until the page is running: before that a click would submit the plain form.
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  // Set while an address waits for its emailed code.
  const [unverified, setUnverified] = useState<{ email: string; password: string } | null>(null);

  const [forgot, setForgot] = useState(false);

  // Only the browser can see the address after "#".
  useEffect(() => {
    setCreating(location.hash === "#new");
    const failed = new URLSearchParams(location.search).get("error");
    if (failed) setError(returned(failed));
    setBusy(false);
    // Coming back from Google with the back button can restore this page still disabled.
    const restored = () => setBusy(false);
    addEventListener("pageshow", restored);
    return () => removeEventListener("pageshow", restored);
  }, []);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const email = String(data.get("email"));
    const password = String(data.get("password"));
    setBusy(true);
    setError("");
    try {
      await auth(`${creating ? "sign-up" : "sign-in"}/email`, "POST", {
        email,
        password,
        ...(creating ? { name: email } : {}),
      });
      // Signing up gives no session until the address is proven.
      if (!creating) return onDone();
      setUnverified({ email, password });
    } catch (e) {
      // Signing in to an unproven address sends a new code.
      if (e instanceof RequestError && e.code === "EMAIL_NOT_VERIFIED") {
        setUnverified({ email, password });
      } else {
        setError((e as Error).message);
      }
    }
    setBusy(false);
  };

  const continueWithGoogle = async () => {
    setBusy(true);
    setError("");
    try {
      const { url } = await auth<{ url: string }>("sign-in/social", "POST", {
        provider: "google",
        callbackURL: "/dashboard",
        errorCallbackURL: "/dashboard",
      });
      location.assign(url);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };

  if (unverified) {
    return <VerifyEmail {...unverified} onDone={onDone} onBack={() => setUnverified(null)} />;
  }

  if (forgot) return <ResetPassword onDone={onDone} onBack={() => setForgot(false)} />;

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
      {google && (
        <div className="grid gap-5">
          <button
            type="button"
            className="btn plain justify-center"
            disabled={busy}
            onClick={() => void continueWithGoogle()}
          >
            <GoogleMark /> Continue with Google
          </button>
          <p className="text-center text-muted">or use your email</p>
        </div>
      )}
      <form method="post" className="grid gap-5" onSubmit={(event) => void submit(event)}>
        <label className="field">
          <span className="label">Email</span>
          <input className="input" name="email" type="email" autoComplete="email" required />
        </label>
        <Password
          name="password"
          label="Password"
          fresh={creating}
          hint={creating ? `At least ${MIN_PASSWORD} characters.` : undefined}
        />
        {!creating && (
          <button
            type="button"
            className="textlink justify-self-end text-muted"
            onClick={() => setForgot(true)}
          >
            Forgot your password?
          </button>
        )}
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

function GoogleMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59A14.5 14.5 0 0 1 9.76 24c0-1.59.28-3.14.76-4.59l-7.98-6.19A23.94 23.94 0 0 0 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </svg>
  );
}
