"use client";

import { api } from "../../api";
import { Loading, Problem, useToast } from "../../ui";
import { MIN_PASSWORD, Password } from "../password";
import { Ago, useLoad, useSession, useWork } from "../shell";

type Device = { id: string; createdAt: string; userAgent?: string | null };

const loadDevices = async () => {
  const [now, all] = await Promise.all([
    api<{ session: Device } | null>("/api/auth/get-session"),
    api<Device[]>("/api/auth/list-sessions"),
  ]);
  const here = now?.session.id;
  return all
    .map((device) => ({ ...device, here: device.id === here }))
    .sort((a, b) => Number(b.here) - Number(a.here) || b.createdAt.localeCompare(a.createdAt));
};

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

export default function Account() {
  const { email, signOut } = useSession();
  const { data: devices, error, reload } = useLoad(loadDevices);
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
          <Problem text={error?.message ?? leaving.error} />
          {!devices && !error && <Loading>Finding your devices</Loading>}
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
                  await api("/api/auth/revoke-other-sessions", "POST", {});
                  say("Your other devices are signed out");
                  await reload();
                })
              }
            >
              Sign out the others
            </button>
          )}
        </section>

        <section className="step">
          <h2>Change your password</h2>
          <form
            className="grid gap-5"
            onSubmit={(event) => {
              event.preventDefault();
              const form = event.currentTarget;
              const data = new FormData(form);
              void password.run("change", async () => {
                await api("/api/auth/change-password", "POST", {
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
                await reload();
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
      </div>
    </div>
  );
}
