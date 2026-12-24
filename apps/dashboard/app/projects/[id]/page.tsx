"use client";

import type { DiagnosticRecord, TransportConfig } from "@3rike-connect/contracts";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { api } from "../../api";

type Domain = { id: string; origin: string; status: string };
type Project = {
  publicId: string;
  name: string;
  environment: string;
  status: string;
  networks: string[];
  domains: Domain[];
};
type Challenge = { name: string; value: string; expiresAt: string };

const OUTCOME: Record<DiagnosticRecord["outcome"], string> = {
  ok: "relay accepted a pairing",
  not_configured: "no WalletConnect ID",
  disabled: "mobile wallets are off",
  invalid_project_id: "Reown does not accept the ID",
  origin_denied: "origin is not on your Reown allowlist",
  rate_limited: "Reown is rate limiting the project",
  relay_unreachable: "relay unreachable",
};

export default function ProjectPage() {
  const { id } = useParams<{ id: string }>();
  const base = `/v1/projects/${id}`;
  const [project, setProject] = useState<Project | null>(null);
  const [challenge, setChallenge] = useState<Challenge | null>(null);
  const [transport, setTransport] = useState<TransportConfig | null>(null);
  const [diagnostics, setDiagnostics] = useState<DiagnosticRecord[]>([]);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setProject(await api<Project>(base));
    setTransport(await api<TransportConfig>(`${base}/transport-config`));
    const report = await api<{ diagnostics: DiagnosticRecord[] }>(
      `${base}/transport-config/diagnostics`,
    );
    setDiagnostics(report.diagnostics);
  }, [base]);
  useEffect(() => void load().catch((e: Error) => setError(e.message)), [load]);

  const run = (work: () => Promise<unknown>) => {
    setError("");
    work()
      .then(load)
      .catch((e: Error) => setError(e.message));
  };

  const addDomain = async (origin: string) => {
    const added = await api<{ challenge: Challenge | null }>(`${base}/domains`, "POST", { origin });
    setChallenge(added.challenge);
  };

  const alert = error && (
    <p role="alert" className="text-red-600">
      {error}
    </p>
  );
  if (!project || !transport) return alert || <p>Loading…</p>;

  const snippet = `const { client } = await create3rikeConnect({
  projectId: "${project.publicId}",
  chains: ["stellar:${project.networks[0] === "mainnet" ? "pubnet" : "testnet"}"],
  // Optional if saved below. A value here overrides the saved one.
  walletConnectProjectId: "<your WalletConnect project ID>",
  apiUrl: "<your 3rike Connect API URL>",
});
await client.initialize();`;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-xl font-semibold">{project.name}</h1>
        <p>
          {project.environment}, {project.status}, {project.networks.join(" and ")}
        </p>
      </div>
      {alert}

      <section>
        <h2 className="font-semibold">Project ID</h2>
        <p className="my-1 text-sm">Publishable. It is safe in frontend code.</p>
        <code className="break-all">{project.publicId}</code>{" "}
        <button
          className="btn"
          onClick={() => void navigator.clipboard.writeText(project.publicId)}
        >
          Copy
        </button>
        <pre className="mt-3 overflow-x-auto rounded-md border border-neutral-300 p-3 text-sm">
          {snippet}
        </pre>
        <p className="text-sm">The SDK package is not published yet.</p>
      </section>

      <section>
        <h2 className="font-semibold">Allowed origins</h2>
        {project.domains.length === 0 && (
          <p className="my-2">No origins yet. The SDK will be refused until one is verified.</p>
        )}
        <ul className="my-2 divide-y divide-neutral-300">
          {project.domains.map((domain) => (
            <li key={domain.id} className="flex flex-wrap items-center gap-2 py-2">
              <span className="break-all">{domain.origin}</span>
              <span>{domain.status}</span>
              {domain.status !== "verified" && (
                <>
                  <button
                    className="btn"
                    onClick={() =>
                      run(async () => {
                        await api(`${base}/domains/${domain.id}/verify`, "POST");
                        setChallenge(null);
                      })
                    }
                  >
                    Verify
                  </button>
                  <button className="btn" onClick={() => run(() => addDomain(domain.origin))}>
                    New challenge
                  </button>
                </>
              )}
              <button
                className="btn"
                onClick={() => {
                  if (confirm(`Remove ${domain.origin}? The SDK will stop working there.`)) {
                    run(() => api(`${base}/domains/${domain.id}`, "DELETE"));
                  }
                }}
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
        {challenge && (
          <div className="my-3 rounded-md border border-neutral-400 p-3 text-sm">
            <p>Add this DNS TXT record, then press Verify. The value is shown only once.</p>
            <p className="break-all">
              Name: <code>{challenge.name}</code>
            </p>
            <p className="break-all">
              Value: <code>{challenge.value}</code>
            </p>
            <p>Expires {new Date(challenge.expiresAt).toLocaleString()}.</p>
          </div>
        )}
        <form
          className="flex flex-wrap gap-2"
          onSubmit={(event: FormEvent<HTMLFormElement>) => {
            event.preventDefault();
            const form = event.currentTarget;
            const origin = String(new FormData(form).get("origin"));
            run(async () => {
              await addDomain(origin);
              form.reset();
            });
          }}
        >
          <input
            name="origin"
            type="url"
            aria-label="Origin"
            placeholder={
              project.environment === "development"
                ? "http://localhost:5173"
                : "https://app.example.com"
            }
            required
          />
          <button className="btn">Add origin</button>
        </form>
      </section>

      <section>
        <h2 className="font-semibold">Mobile wallets (WalletConnect)</h2>
        <p className="my-1 text-sm">
          Browser extensions need nothing here. For phones and QR codes, create a project at
          dashboard.reown.com, add your origins to its allowlist, then pass its ID to the SDK as{" "}
          <code>walletConnectProjectId</code> or save it here. Your users never enter either ID.
        </p>
        <p className="my-1 text-sm">
          {!transport.enabled
            ? "Off: the SDK offers no mobile route, even if your code passes an ID."
            : transport.walletConnectProjectId
              ? "Saved ID in use unless your code passes one. Not verified with Reown."
              : "No saved ID. Mobile works only if your code passes one."}
        </p>
        <form
          key={transport.revision}
          className="flex flex-col items-start gap-2"
          onSubmit={(event: FormEvent<HTMLFormElement>) => {
            event.preventDefault();
            const data = new FormData(event.currentTarget);
            const walletConnectProjectId = String(data.get("walletConnectProjectId")).trim();
            run(() =>
              api(`${base}/transport-config`, "PUT", {
                enabled: data.get("enabled") === "on",
                walletConnectProjectId: walletConnectProjectId || undefined,
                revision: transport.revision,
              }),
            );
          }}
        >
          <label className="flex items-center gap-2">
            <input type="checkbox" name="enabled" defaultChecked={transport.enabled} />
            Allow mobile wallets
          </label>
          <label className="flex w-full flex-col gap-1">
            WalletConnect project ID (optional)
            <input
              name="walletConnectProjectId"
              defaultValue={transport.walletConnectProjectId ?? ""}
              autoComplete="off"
              spellCheck={false}
            />
          </label>
          <div className="flex flex-wrap gap-2">
            <button className="btn">Save</button>
            {transport.walletConnectProjectId && (
              <button
                type="button"
                className="btn"
                onClick={() =>
                  run(() => api(`${base}/transport-config/walletconnect-id`, "DELETE"))
                }
              >
                Remove saved ID
              </button>
            )}
          </div>
        </form>
        <h3 className="mt-3 font-semibold">Connection tests</h3>
        {diagnostics.length === 0 ? (
          <p className="text-sm">
            None yet. Call <code>runDiagnostics()</code> on your registered origin.
          </p>
        ) : (
          <ul className="my-1 text-sm">
            {diagnostics.slice(0, 5).map((d) => (
              <li key={d.reportedAt} className="break-all">
                {new Date(d.reportedAt).toLocaleString()}: {OUTCOME[d.outcome]} ({d.origin})
              </li>
            ))}
          </ul>
        )}
        <p className="text-sm">
          A managed ID is not available. No wallet has been verified on a real device yet.
        </p>
      </section>

      <button
        className="btn self-start"
        disabled={project.status === "disabled"}
        onClick={() => {
          if (confirm("Disable this project? The SDK will be refused.")) {
            run(() => api(`${base}/disable`, "POST"));
          }
        }}
      >
        Disable project
      </button>
    </div>
  );
}
