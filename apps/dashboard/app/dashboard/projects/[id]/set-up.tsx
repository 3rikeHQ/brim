"use client";

import type { DiagnosticRecord, TransportConfig } from "@brim/contracts";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { call } from "../../../api";
import {
  BRAND,
  CREATE_CLIENT,
  HOOK,
  PUBLIC_API_URL,
  REACT_PACKAGE,
  SDK_PACKAGE,
} from "../../../brand";
import { Code, Problem, Readout, Slide, Turn, useToast } from "../../../ui";
import {
  addDomain,
  removeDomain,
  removeWalletConnectId,
  saveTransport,
  verifyDomain,
} from "../../actions";
import { Ago, Confirm, useWork } from "../../shell";
import { stepsOf } from "../../steps";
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

const NEXT: Record<string, string> = {
  site: "Add your site",
  code: "Connect your code",
  phones: "Turn on phone wallets",
};

export function SetUp({
  transport,
  tests,
}: {
  transport: TransportConfig;
  tests: DiagnosticRecord[];
}) {
  const { project } = useProject();
  const steps = stepsOf(
    project.domains.some((domain) => domain.status === "verified"),
    tests[0]?.outcome,
  );
  const done = steps.filter((step) => step.done).length;
  const next = steps.find((step) => !step.done)?.id;
  // The next step is open. The others open when asked, and stay as they were left.
  const [chosen, setChosen] = useState<Record<string, boolean>>({});
  const at = (id: string) => {
    const step = steps.find((s) => s.id === id)!;
    const open = chosen[id] ?? id === next;
    return {
      id,
      title: step.name,
      state: step.done ? "done" : id === next ? "now" : "later",
      open,
      onToggle: () => setChosen((all) => ({ ...all, [id]: !open })),
    } as const;
  };

  return (
    <div className="grid min-w-0 max-w-3xl gap-6">
      <header className="grid gap-1">
        <h1>{next ? NEXT[next] : "Your project is ready"}</h1>
        <p className="text-muted">
          {done} of {steps.length} done
        </p>
      </header>
      <div className="trace">
        <Step {...at("id")} summary="Ready to copy">
          <p>It tells {BRAND} which app is asking. It is public, so it is safe in your frontend.</p>
          <Readout text={project.publicId} label="Copy project ID" />
        </Step>
        <Sites {...at("site")} />
        <YourCode step={at("code")} project={project} tests={tests} />
        <Phones step={at("phones")} transport={transport} />
      </div>
    </div>
  );
}

type StepProps = {
  id: string;
  title: string;
  state: "done" | "now" | "later";
  open: boolean;
  onToggle: () => void;
};

function Step({
  id,
  title,
  state,
  open,
  onToggle,
  summary,
  children,
}: StepProps & { summary: string; children: ReactNode }) {
  return (
    <section id={id} className="step" data-state={state}>
      <h2>
        <button type="button" aria-expanded={open} aria-controls={`${id}-body`} onClick={onToggle}>
          {title}
          <span className="sr-only">{state === "done" ? ", done" : ", not done"}</span>
        </button>
      </h2>
      {!open && <p className="hint">{summary}</p>}
      <div id={`${id}-body`} className="step-body" hidden={!open}>
        {children}
      </div>
    </section>
  );
}

const WAIT_MS = 10_000;
const HELP_AFTER_MS = 2 * 60_000;
const STOP_AFTER_MS = 10 * 60_000;

/** Looks again while this page waits to hear from your app, and says so. */
function Waiting() {
  const router = useRouter();
  const [since, setSince] = useState(0);
  useEffect(() => {
    const started = Date.now();
    const timer = setInterval(() => {
      const passed = Date.now() - started;
      setSince(passed);
      if (passed >= STOP_AFTER_MS) clearInterval(timer);
      else if (!document.hidden) router.refresh();
    }, WAIT_MS);
    return () => clearInterval(timer);
  }, [router]);
  return (
    <div role="status" className="grid gap-2">
      <p className="waiting">
        {since >= STOP_AFTER_MS
          ? "Stopped checking. Reload the page to look again."
          : "Waiting for a connection test from your app"}
      </p>
      {since >= HELP_AFTER_MS && (
        <p className="hint">
          Still nothing? Check that the project ID and API address match the code above, that your
          site is allowed, and that <code>runDiagnostics</code> ran on the page.
        </p>
      )}
    </div>
  );
}

type Challenge = { name: string; value: string; expiresAt: string };

function Sites(step: StepProps) {
  const { project, manages } = useProject();
  const work = useWork();
  const say = useToast();
  // The record is only shown when it is made: we keep a hash of it, not the value.
  const [records, setRecords] = useState<Record<string, Challenge>>({});
  const [removing, setRemoving] = useState<Domain | null>(null);
  const local = project.environment === "development";
  const verified = project.domains.filter((domain) => domain.status === "verified").length;

  const add = (origin: string, form?: HTMLFormElement) =>
    work.run("add", async () => {
      const added = await call(addDomain(project.id, origin));
      if (added.challenge) setRecords((all) => ({ ...all, [added.id]: added.challenge! }));
      else say(`${origin} is ready to use`);
      form?.reset();
    });
  const verify = (domain: Domain) =>
    work.run(domain.id, async () => {
      await call(verifyDomain(project.id, domain.id));
      say(`${domain.origin} is verified`);
    });

  return (
    <Step
      {...step}
      summary={
        verified ? `${verified} verified` : "Recommended: stop other sites using your project ID"
      }
    >
      <p>
        Recommended. Your project ID is public, and listing your sites stops other sites using it.{" "}
        {local
          ? "Localhost works straight away. A live domain needs one DNS record."
          : "Each one needs a DNS record, to show that it is yours."}
      </p>
      <p className="hint">
        {verified
          ? "Only the verified sites below can use it, so list every address you run your app on."
          : "Right now any site can use it. Once one is verified, only verified sites can."}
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
              await call(removeDomain(project.id, removing.id));
              setRemoving(null);
              say(`${removing.origin} is removed`);
            })
          }
        >
          <p>
            {removing.status !== "verified" ? (
              <>This only takes it off your list.</>
            ) : verified > 1 ? (
              <>
                Wallet connection will stop working on{" "}
                <b className="font-medium text-ink">{removing.origin}</b>, at most a minute from
                now.
              </>
            ) : (
              <>This is your last verified site. Without it, any site can use your project ID.</>
            )}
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

function YourCode({
  step,
  project,
  tests,
}: {
  step: StepProps;
  project: Project;
  tests: DiagnosticRecord[];
}) {
  const [react, setReact] = useState(true);
  return (
    <Step
      {...step}
      summary={tests.length ? "We have heard from your app" : "Add the connect button"}
    >
      <p>This is your project, ready to paste.</p>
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

      <h3 className="mt-4">Connection tests</h3>
      <p>Then run this once from a page inside the provider, to check it works.</p>
      <Code>{`const { runDiagnostics } = ${HOOK}();
await runDiagnostics?.();`}</Code>
      {step.open && tests[0]?.outcome !== "ok" && <Waiting />}
      {tests.length > 0 && (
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
      )}
    </Step>
  );
}

function Phones({ step, transport }: { step: StepProps; transport: TransportConfig }) {
  const { project, manages } = useProject();
  const work = useWork();
  const say = useToast();
  const saved = transport.walletConnectProjectId;

  const save = (enabled: boolean, walletConnectProjectId: string, done: string) =>
    work.run("save", async () => {
      await call(
        saveTransport(project.id, {
          enabled,
          walletConnectProjectId: walletConnectProjectId || undefined,
          revision: transport.revision,
        }),
      );
      say(done);
    });

  return (
    <Step {...step} summary="Optional: QR codes and phone wallets">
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
                    await call(removeWalletConnectId(project.id));
                    say("WalletConnect ID removed");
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

      <p className="hint">Run the connection test again after changing these.</p>
    </Step>
  );
}
