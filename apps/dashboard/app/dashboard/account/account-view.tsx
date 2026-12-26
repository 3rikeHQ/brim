"use client";

import { useRouter } from "next/navigation";
import { auth } from "../../api";
import { Problem, useToast } from "../../ui";
import { MIN_PASSWORD, Password } from "../password";
import { Ago, useSession, useWork } from "../shell";

export type Device = { id: string; createdAt: string; userAgent?: string | null; here: boolean };

const BROWSERS = [
  [/Edg\//, "Edge"],
  [/OPR\//, "Opera"],
  [/Firefox\/|FxiOS\//, "Firefox"],
  [/Chrome\/|CriOS\//, "Chrome"],
  [/Safari\//, "Safari"],
] as const;
const SYSTEMS = [
  [/iPhone/, "iPhone"],
  [/iPad/, "iPad"],
  [/Android/, "Android"],
  [/Mac OS X/, "Mac"],
  [/Windows/, "Windows"],
  [/Linux/, "Linux"],
] as const;

function nameOf(agent?: string | null) {
  const browser = BROWSERS.find(([is]) => is.test(agent ?? ""))?.[1];
  const system = SYSTEMS.find(([is]) => is.test(agent ?? ""))?.[1];
  return [browser ?? "Unknown browser", system].filter(Boolean).join(", ");
}

export function Account({
  devices,
  passwordless,
  problem,
}: {
  devices?: Device[];
  passwordless?: boolean;
  problem?: string;
}) {
  const { email, signOut } = useSession();
  const router = useRouter();
  const password = useWork();
  const leaving = useWork();
  const say = useToast();

  return (
    <div className="page grid gap-14">
      <header className="flex flex-wrap items-end justify-between gap-5">
        <div className="grid min-w-0 gap-3">
          <h1 className="!text-[3.25rem]">Account</h1>
          <p className="break-all text-muted">{email}</p>
        </div>
        <button className="btn plain" onClick={() => void leaving.run("out", signOut)}>
          Sign out
        </button>
      </header>

      <div className="account">
        <section className="step">
          <h2>Your devices</h2>
          <Problem text={problem ?? leaving.error} />
          {devices && (
            <ul className="rows">
              {devices.map((device) => (
                <li key={device.id} className="row">
                  <span className="grid">
                    <b>{nameOf(device.userAgent)}</b>
                    <small className="text-muted">
                      Signed in <Ago at={device.createdAt} />
                    </small>
                  </span>
                  {device.here && <i className="stamp ok ml-auto">This device</i>}
                </li>
              ))}
            </ul>
          )}
          {devices && devices.length > 1 && (
            <button
              className="btn plain justify-self-start"
              disabled={!!leaving.busy}
              onClick={() =>
                void leaving.run("others", async () => {
                  await auth("revoke-other-sessions", "POST", {});
                  say("Your other devices are signed out");
                  router.refresh();
                })
              }
            >
              Sign out the others
            </button>
          )}
        </section>

        {passwordless ? (
          <section className="step">
            <h2>Your password</h2>
            <p className="text-muted">
              You sign in with Google, so there is no password. To add one, sign out and choose
              “Forgot your password?”.
            </p>
          </section>
        ) : (
          <section className="step">
            <h2>Change your password</h2>
            <form
              method="post"
              className="grid gap-5"
              onSubmit={(event) => {
                event.preventDefault();
                const form = event.currentTarget;
                const data = new FormData(form);
                void password.run("change", async () => {
                  await auth("change-password", "POST", {
                    currentPassword: data.get("current"),
                    newPassword: data.get("new"),
                    revokeOtherSessions: true,
                  }).catch((e: Error) => {
                    // There are two passwords on this form. Say which one.
                    if (e.message !== "Invalid password") throw e;
                    throw new Error("That is not your current password.");
                  });
                  form.reset();
                  say("Password changed");
                  router.refresh();
                });
              }}
            >
              {/* Lets a password manager know which account this is. */}
              <input type="hidden" name="username" autoComplete="username" value={email} readOnly />
              <Password name="current" label="Current password" />
              <Password
                name="new"
                label="New password"
                fresh
                hint={`At least ${MIN_PASSWORD} characters. Your other devices will be signed out.`}
              />
              <Problem text={password.error} onClose={password.clear} />
              <button className="btn justify-self-start" disabled={!!password.busy}>
                {password.busy ? "Changing" : "Change password"}
              </button>
            </form>
          </section>
        )}
      </div>
    </div>
  );
}
