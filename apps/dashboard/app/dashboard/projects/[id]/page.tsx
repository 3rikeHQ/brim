"use client";

import type { DiagnosticRecord, TransportConfig } from "@3rike-connect/contracts";
import { useCallback, useState, type FormEvent, type ReactNode } from "react";
import { api } from "../../../api";
import {
  BRAND,
  CREATE_CLIENT,
  HOOK,
  PUBLIC_API_URL,
  REACT_PACKAGE,
  SDK_PACKAGE,
} from "../../../brand";
import { Code, Cup, Loading, Problem, Readout, Slide, Turn, useToast } from "../../../ui";
import { Ago, Confirm, useLoad, useWork } from "../../shell";
import { useProject, type Domain, type Project } from "./project";

const OUTCOME: Record<DiagnosticRecord["outcome"], string> = {
  ok: "Phone wallets can connect",
  not_configured: "No WalletConnect ID was set",
  disabled: "Phone wallets are switched off",
  invalid_project_id: "Reown does not accept the ID",
  origin_denied: "This site is not on your Reown allowlist",
  rate_limited: "Reown is limiting how often you connect",
  relay_unreachable: "The WalletConnect relay could not be reached",
};

export default function SetUp() {
  const { project, base } = useProject();
  const { data, error, reload } = useLoad(
    useCallback(async () => {
      const [transport, report] = await Promise.all([
        api<TransportConfig>(`${base}/transport-config`),
        api<{ diagnostics: DiagnosticRecord[] }>(`${base}/transport-config/diagnostics`),
      ]);
      return { transport, tests: report.diagnostics };
    }, [base]),
  );
  if (!data) {
    return error ? <Problem text={error.message} /> : <Loading>Checking your set up</Loading>;
  }

  const { transport, tests } = data;
  const steps = [
    { id: "id", name: "Project ID", done: true },
    { id: "site", name: "Your site", done: project.domains.some((d) => d.status === "verified") },
    // A test is the first thing we ever hear from the code itself.
    { id: "code", name: "Your code", done: tests.length > 0 },
    { id: "phones", name: "Phone wallets", done: tests[0]?.outcome === "ok" },
  ];
  const done = steps.filter((step) => step.done).length;

  return (
    <div className="setup">
      <aside>
        <Cup level={done / steps.length} className="text-[88px]" />
        <p className="text-lg">
          {done === steps.length ? (
            <>
              Filled to <em>the brim.</em>
            </>
          ) : (
            `${done} of ${steps.length} done`
          )}
        </p>
        <ol>
          {steps.map((step) => (
            <li key={step.id}>
              <a href={`#${step.id}`}>
                <Cup level={step.done ? 1 : 0} />
                {step.name}
                <span className="sr-only">{step.done ? ", done" : ", not done"}</span>
              </a>
            </li>
          ))}
        </ol>
      </aside>
      <div className="grid min-w-0 gap-16">
        {error && <Problem text={error.message} />}
        <Step id="id" title="Project ID">
          <p>It tells {BRAND} which app is asking. It is public, so it is safe in your frontend.</p>
          <Readout text={project.publicId} label="Copy project ID" />
        </Step>
        <Sites />
        <YourCode project={project} heard={tests.length > 0} />
        <Phones transport={transport} tests={tests} onChange={reload} />
      </div>
    </div>
  );
}

function Step({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section id={id} className="step">
      <h2>{title}</h2>
      {children}
    </section>
  );
}

type Challenge = { name: string; value: string; expiresAt: string };

function Sites() {
  const { project, base, manages, reload } = useProject();
  const work = useWork();
  const say = useToast();
  // The record is only shown when it is made: we keep a hash of it, not the value.
  const [records, setRecords] = useState<Record<string, Challenge>>({});
  const [removing, setRemoving] = useState<Domain | null>(null);
  const local = project.environment === "development";

  const add = (origin: string, form?: HTMLFormElement) =>
    work.run("add", async () => {
      const added = await api<{ id: string; challenge: Challenge | null }>(
        `${base}/domains`,
        "POST",
        { origin },
      );
      if (added.challenge) setRecords((all) => ({ ...all, [added.id]: added.challenge! }));
      else say(`${origin} is ready to use`);
      form?.reset();
      await reload();
    });
  const verify = (domain: Domain) =>
    work.run(domain.id, async () => {
      await api(`${base}/domains/${domain.id}/verify`, "POST");
      say(`${domain.origin} is verified`);
      await reload();
    });

  return (
    <Step id="site" title="Your site">
      <p>
        The SDK only answers on sites you list here.{" "}
        {local
          ? "Localhost works straight away. A live domain needs one DNS record."
          : "Each one needs a DNS record, to show that it is yours."}
      </p>
      {project.domains.length > 0 && (
        <ul className="rows">
          {project.domains.map((domain) => {
            const record = records[domain.id];
            const waiting = domain.status !== "verified";
            return (
              <li key={domain.id}>
                <div className="row">
                  <b className="break-all">{domain.origin}</b>
                  <i className={`stamp ${waiting ? "wait" : "ok"}`}>
                    {waiting ? "Waiting for DNS" : "Verified"}
                  </i>
                  {manages && (
                    <span className="ml-auto flex gap-1">
                      {waiting && !record && (
                        <button
                          className="btn plain small"
                          disabled={!!work.busy}
                          onClick={() => void add(domain.origin)}
                        >
                          Get a DNS record
                        </button>
                      )}
                      <button
                        className="btn quiet small"
                        onClick={() => {
                          work.clear();
                          setRemoving(domain);
                        }}
                      >
                        Remove
                      </button>
                    </span>
                  )}
                </div>
                {waiting && record && (
                  <div className="grid gap-4 pb-6">
                    <p className="text-muted">
                      Add this TXT record where you manage your domain. We show the value once.
                    </p>
                    <div className="field">
                      <span className="label">Name</span>
                      <Readout text={record.name} label="Copy record name" />
                    </div>
                    <div className="field">
                      <span className="label">Value</span>
                      <Readout text={record.value} label="Copy record value" />
                    </div>
                    <div className="flex flex-wrap items-center gap-4">
                      <button
                        className="btn small"
                        disabled={!!work.busy}
                        onClick={() => void verify(domain)}
                      >
                        {work.busy === domain.id ? "Checking" : "Check the record"}
                      </button>
                      <span className="hint">
                        Works until{" "}
                        {new Date(record.expiresAt).toLocaleString(undefined, {
                          dateStyle: "medium",
                          timeStyle: "short",
                        })}
                        .
                      </span>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {!removing && <Problem text={work.error} onClose={work.clear} />}
      {manages && (
        <form
          className="flex flex-wrap gap-2"
          onSubmit={(event: FormEvent<HTMLFormElement>) => {
            event.preventDefault();
            const form = event.currentTarget;
            void add(String(new FormData(form).get("origin")).trim(), form);
          }}
        >
          <input
            className="input min-w-0 flex-[1_1_260px]"
            name="origin"
            type="url"
            aria-label="Site address"
            placeholder={local ? "http://localhost:5173" : "https://app.example.com"}
            required
          />
          <button className="btn" disabled={!!work.busy}>
            Add site
          </button>
        </form>
      )}
      {removing && (
        <Confirm
          title="Remove this site?"
          action="Remove site"
          work={work}
          onClose={() => {
            work.clear();
            setRemoving(null);
          }}
          onConfirm={() =>
            void work.run("remove", async () => {
              await api(`${base}/domains/${removing.id}`, "DELETE");
              setRemoving(null);
              say(`${removing.origin} is removed`);
              await reload();
            })
          }
        >
          <p>
            Wallet connection will stop working on{" "}
            <b className="font-medium text-ink">{removing.origin}</b>, at most a minute from now.
          </p>
        </Confirm>
      )}
    </Step>
  );
}

const chains = (project: Project) =>
  project.networks.map((n) => `"stellar:${n === "mainnet" ? "pubnet" : "testnet"}"`).join(", ");

const inReact = (
  project: Project,
) => `import { ConnectButton, ConnectProvider } from "${REACT_PACKAGE}";

export function App() {
  return (
    <ConnectProvider
      options={{
        projectId: "${project.publicId}",
        apiUrl: "${PUBLIC_API_URL}",
        chains: [${chains(project)}],
      }}
    >
      <ConnectButton />
    </ConnectProvider>
  );
}`;

const inJavaScript = (project: Project) => `import { ${CREATE_CLIENT} } from "${SDK_PACKAGE}";

const { client } = await ${CREATE_CLIENT}({
  projectId: "${project.publicId}",
  apiUrl: "${PUBLIC_API_URL}",
  chains: [${chains(project)}],
});
await client.initialize();`;

function YourCode({ project, heard }: { project: Project; heard: boolean }) {
  const [react, setReact] = useState(true);
  return (
    <Step id="code" title="Your code">
      <p>
        This is your project, ready to paste.{" "}
        {heard
          ? "We have heard from it on your site."
          : "This step fills once you run a connection test, below."}
      </p>
      <Slide className="seg justify-self-start" role="group" aria-label="Kind of app">
        <button aria-pressed={react} onClick={() => setReact(true)}>
          React
        </button>
        <button aria-pressed={!react} onClick={() => setReact(false)}>
          JavaScript
        </button>
      </Slide>
      <Turn at={react ? 0 : 1}>
        <Code>{react ? inReact(project) : inJavaScript(project)}</Code>
      </Turn>
      <p className="hint">
        {BRAND} is pre-alpha. The packages are not on npm yet, and their names may still change.
      </p>
    </Step>
  );
}

function Phones({
  transport,
  tests,
  onChange,
}: {
  transport: TransportConfig;
  tests: DiagnosticRecord[];
  onChange: () => Promise<void>;
}) {
  const { base, manages } = useProject();
  const work = useWork();
  const say = useToast();
  const saved = transport.walletConnectProjectId;

  const save = (enabled: boolean, walletConnectProjectId: string, done: string) =>
    work.run("save", async () => {
      await api(`${base}/transport-config`, "PUT", {
        enabled,
        walletConnectProjectId: walletConnectProjectId || undefined,
        revision: transport.revision,
      });
      say(done);
      await onChange();
    });

  return (
    <Step id="phones" title="Phone wallets">
      <p>
        Optional. Browser extensions work without this. QR codes and phone wallets go through
        WalletConnect, which needs a free ID of your own: make a project at{" "}
        <a
          className="textlink text-ink"
          href="https://dashboard.reown.com"
          target="_blank"
          rel="noreferrer"
        >
          dashboard.reown.com
        </a>{" "}
        and add your site to its allowlist.
      </p>
      <label className="flex cursor-pointer items-center gap-3.5">
        <input
          type="checkbox"
          role="switch"
          className="switch"
          checked={transport.enabled}
          disabled={!manages || !!work.busy}
          onChange={(event) =>
            void save(
              event.target.checked,
              "",
              event.target.checked ? "Phone wallets are on" : "Phone wallets are off",
            )
          }
        />
        Allow phone wallets
      </label>
      {transport.enabled && (
        <form
          key={transport.revision}
          className="field"
          onSubmit={(event) => {
            event.preventDefault();
            const id = String(new FormData(event.currentTarget).get("id")).trim();
            void save(true, id, "WalletConnect ID saved");
          }}
        >
          <label className="label" htmlFor="walletconnect">
            WalletConnect project ID
          </label>
          <div className="flex flex-wrap gap-2">
            <input
              className="input min-w-0 flex-[1_1_260px] font-mono text-sm"
              id="walletconnect"
              name="id"
              defaultValue={saved ?? ""}
              autoComplete="off"
              spellCheck={false}
              disabled={!manages}
              required
            />
            {manages && (
              <button className="btn" disabled={!!work.busy}>
                Save
              </button>
            )}
            {manages && saved && (
              <button
                type="button"
                className="btn quiet"
                disabled={!!work.busy}
                onClick={() =>
                  void work.run("clear", async () => {
                    await api(`${base}/transport-config/walletconnect-id`, "DELETE");
                    say("WalletConnect ID removed");
                    await onChange();
                  })
                }
              >
                Remove
              </button>
            )}
          </div>
          <p className="hint">
            {saved
              ? "Used unless your code passes its own. A test shows whether Reown accepts it."
              : "You can also pass it in your code as walletConnectProjectId."}
          </p>
        </form>
      )}
      <Problem text={work.error} onClose={work.clear} />

      <h3 className="mt-6">Connection tests</h3>
      <p>
        A test checks that phone wallets can reach your site. Run it from a page with the provider,
        then come back here.
      </p>
      <Code>{`const { runDiagnostics } = ${HOOK}();
await runDiagnostics?.();`}</Code>
      {tests.length > 0 ? (
        <ul className="rows">
          {tests.slice(0, 5).map((test) => (
            <li key={test.reportedAt} className="row">
              <span className="grid">
                <b>{OUTCOME[test.outcome]}</b>
                <small className="break-all text-muted">{test.origin}</small>
              </span>
              <span className="ml-auto flex items-center gap-4 text-sm text-muted">
                <Ago at={test.reportedAt} />
                <i className={`stamp ${test.outcome === "ok" ? "ok" : "bad"}`}>
                  {test.outcome === "ok" ? "Passed" : "Failed"}
                </i>
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="hint">No tests yet.</p>
      )}
    </Step>
  );
}
