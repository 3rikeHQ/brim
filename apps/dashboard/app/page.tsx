"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { api, RequestError } from "./api";

type Organization = { id: string; name: string; role: string };
type Project = { id: string; name: string; environment: string; status: string };

const fields = (event: FormEvent<HTMLFormElement>) => {
  event.preventDefault();
  return Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>;
};

export default function Home() {
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [organizations, setOrganizations] = useState<(Organization & { projects: Project[] })[]>(
    [],
  );
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const { organizations } = await api<{ organizations: Organization[] }>("/v1/organizations");
      setOrganizations(
        await Promise.all(
          organizations.map(async (o) => ({
            ...o,
            ...(await api<{ projects: Project[] }>(`/v1/organizations/${o.id}/projects`)),
          })),
        ),
      );
      setSignedIn(true);
    } catch (e) {
      if (e instanceof RequestError && e.status === 401) setSignedIn(false);
      else setError((e as Error).message);
    }
  }, []);

  useEffect(() => void load(), [load]);

  const run = (work: () => Promise<unknown>) => {
    setError("");
    work()
      .then(load)
      .catch((e: Error) => setError(e.message));
  };

  const alert = error && (
    <p role="alert" className="my-3 text-red-600">
      {error}
    </p>
  );

  if (signedIn === null) return <>{alert || <p>Loading…</p>}</>;

  if (!signedIn) {
    return (
      <form
        className="flex flex-col gap-3"
        onSubmit={(event) => {
          const signUp = (event.nativeEvent as SubmitEvent).submitter?.id === "sign-up";
          const { email, password } = fields(event);
          run(() =>
            api(`/api/auth/${signUp ? "sign-up" : "sign-in"}/email`, "POST", {
              email,
              password,
              ...(signUp ? { name: email } : {}),
            }),
          );
        }}
      >
        <h1 className="text-xl font-semibold">Developer sign in</h1>
        <label className="flex flex-col">
          Email
          <input name="email" type="email" autoComplete="email" required />
        </label>
        <label className="flex flex-col">
          Password (12 characters or more)
          <input
            name="password"
            type="password"
            minLength={12}
            autoComplete="current-password"
            required
          />
        </label>
        <div className="flex gap-2">
          <button className="btn" id="sign-in">
            Sign in
          </button>
          <button className="btn" id="sign-up">
            Create account
          </button>
        </div>
        {alert}
      </form>
    );
  }

  return (
    <div className="flex flex-col gap-8">
      {alert}
      {organizations.map((organization) => (
        <section key={organization.id}>
          <h1 className="text-xl font-semibold">{organization.name}</h1>
          {organization.projects.length === 0 && <p className="my-2">No projects yet.</p>}
          <ul className="my-3 divide-y divide-neutral-300">
            {organization.projects.map((project) => (
              <li key={project.id} className="py-2">
                <Link href={`/projects/${project.id}`} className="underline">
                  {project.name}
                </Link>{" "}
                — {project.environment}, {project.status}
              </li>
            ))}
          </ul>
          <form
            className="flex flex-wrap gap-2"
            onSubmit={(event) => {
              const { name, environment, network } = fields(event);
              run(() =>
                api(`/v1/organizations/${organization.id}/projects`, "POST", {
                  name,
                  environment,
                  networks: [network],
                }),
              );
            }}
          >
            <input name="name" aria-label="Project name" placeholder="Project name" required />
            <select name="environment" aria-label="Environment">
              <option>development</option>
              <option>staging</option>
              <option>production</option>
            </select>
            <select name="network" aria-label="Network">
              <option>testnet</option>
              <option>mainnet</option>
            </select>
            <button className="btn">Create project</button>
          </form>
        </section>
      ))}
      <form
        className="flex flex-wrap gap-2"
        onSubmit={(event) => {
          const { name } = fields(event);
          run(() => api("/v1/organizations", "POST", { name }));
        }}
      >
        <input
          name="name"
          aria-label="Organization name"
          placeholder="Organization name"
          required
        />
        <button className="btn">New organization</button>
      </form>
      <button
        className="btn self-start"
        onClick={() => run(() => api("/api/auth/sign-out", "POST", {}))}
      >
        Sign out
      </button>
    </div>
  );
}
