"use client";

import type { DiagnosticRecord, TransportConfig } from "@brim/contracts";
import { useCallback, useState, type ReactNode } from "react";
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
import { Ago, useLoad, useWork } from "../../shell";
import { stepsOf } from "../../steps";
import { useProject, type Project } from "./project";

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
  const steps = stepsOf(tests[0]?.outcome);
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
      <p className="hint">{BRAND} is pre-alpha, so the packages may still change.</p>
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
        and add your site to its allowlist. That list is where you choose which sites can use it.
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
