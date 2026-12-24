"use client";

import { useCallback, useState } from "react";
import { api } from "../../../../api";
import { BRAND, PUBLIC_API_URL } from "../../../../brand";
import { Check, Code, Cup, Dialog, Loading, Problem, useCopy, useToast } from "../../../../ui";
import { Ago, canManage, Confirm, useLoad, useWork } from "../../../shell";
import { useProject } from "../project";

type Key = {
  id: string;
  name: string;
  hint: string;
  createdAt: string;
  lastUsedAt: string | null;
};

export default function Keys() {
  const { project, base, manages } = useProject();
  // The API refuses to list keys for people who cannot manage them, so do not ask.
  if (!canManage(project.role, project.environment)) {
    return <p className="text-muted">Only people who can manage this project see its keys.</p>;
  }
  return <Manage base={base} active={manages} />;
}

/** In a disabled project you can still revoke a key, because it can still read. */
function Manage({ base, active }: { base: string; active: boolean }) {
  // The examples are for a server, which calls the merchant API.
  const merchant = base.replace("/internal/", "/v1/");
  const { data, error, reload } = useLoad(
    useCallback(() => api<{ keys: Key[] }>(`${base}/keys`), [base]),
  );
  const work = useWork();
  const say = useToast();
  const [naming, setNaming] = useState(false);
  const [made, setMade] = useState<{ name: string; secret: string } | null>(null);
  const [revoking, setRevoking] = useState<Key | null>(null);
  if (!data) return error ? <Problem text={error.message} /> : <Loading>Finding keys</Loading>;

  const { keys } = data;
  const close = () => {
    work.clear();
    setNaming(false);
    setRevoking(null);
  };

  return (
    <div className="grid gap-12">
      {error && <Problem text={error.message} />}
      <div className="flex flex-wrap items-end justify-between gap-5">
        <p className="max-w-[56ch] text-muted">
          A secret key lets your server manage this project without you signing in. Never put one in
          a browser, an app or a repository. Your frontend only needs the project ID.
        </p>
        {active && keys.length > 0 && (
          <button className="btn go" onClick={() => setNaming(true)}>
            Create a key
          </button>
        )}
      </div>

      {made && <Made key={made.secret} {...made} onDone={() => setMade(null)} />}

      {keys.length > 0 ? (
        <ul className="rows">
          {keys.map((key) => (
            <li key={key.id} className="row">
              <span className="grid min-w-[180px]">
                <b className="break-words">{key.name}</b>
                <code className="text-[0.8125rem] text-muted">brim_sk_…{key.hint}</code>
              </span>
              <span className="ml-auto text-right text-sm text-muted">
                {key.lastUsedAt ? (
                  <>
                    Last used <Ago at={key.lastUsedAt} />
                  </>
                ) : (
                  "Never used"
                )}
                <br />
                Created <Ago at={key.createdAt} />
              </span>
              <button className="btn quiet small" onClick={() => setRevoking(key)}>
                Revoke
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <div className="grid justify-items-center gap-5 py-10 text-center">
          <Cup level={0.12} className="text-[72px]" />
          <h2 className="!text-3xl">
            No keys <em>yet.</em>
          </h2>
          {active && (
            <button className="btn go" onClick={() => setNaming(true)}>
              Create a key
            </button>
          )}
        </div>
      )}

      {active && (
        <section className="step">
          <h2>Use a key</h2>
          <p>
            Send it with each request. It can read this project, change its name, networks and phone
            wallets, and read its activity. It cannot make or revoke keys, disable the project, or
            see any other project.
          </p>
          <Code>{`# Read the project
curl ${PUBLIC_API_URL}${merchant} \\
  -H "Authorization: Bearer $BRIM_SECRET_KEY"

# Rename it
curl -X PATCH ${PUBLIC_API_URL}${merchant} \\
  -H "Authorization: Bearer $BRIM_SECRET_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"name": "My app"}'`}</Code>
        </section>
      )}

      {naming && (
        <Dialog title="Create a key" onClose={close}>
          <form
            className="grid gap-6"
            onSubmit={(event) => {
              event.preventDefault();
              const name = String(new FormData(event.currentTarget).get("name"));
              void work.run("create", async () => {
                setMade(await api<Key & { secret: string }>(`${base}/keys`, "POST", { name }));
                setNaming(false);
                await reload();
              });
            }}
          >
            <label className="field">
              <span className="label">Name</span>
              <input
                className="input"
                name="name"
                maxLength={100}
                placeholder="Deploy script"
                autoFocus
                required
              />
              <span className="hint">Say where it will be used, so you know what to revoke.</span>
            </label>
            <Problem text={work.error} />
            <div className="flex flex-wrap justify-end gap-2">
              <button type="button" className="btn plain" onClick={close}>
                Cancel
              </button>
              <button className="btn go" disabled={!!work.busy}>
                {work.busy ? "Creating" : "Create key"}
              </button>
            </div>
          </form>
        </Dialog>
      )}
      {revoking && (
        <Confirm
          title="Revoke this key?"
          action="Revoke key"
          work={work}
          onClose={close}
          onConfirm={() =>
            void work.run("revoke", async () => {
              await api(`${base}/keys/${revoking.id}`, "DELETE");
              setRevoking(null);
              say(`${revoking.name} is revoked`);
              await reload();
            })
          }
        >
          <p>
            Anything using <b className="font-medium text-ink">{revoking.name}</b> will be refused
            straight away. You cannot bring a key back.
          </p>
        </Confirm>
      )}
    </div>
  );
}

/** The one time the whole key is on screen. It stays until they say they have it. */
function Made({ name, secret, onDone }: { name: string; secret: string; onDone: () => void }) {
  const { copied, copy } = useCopy();
  return (
    <section className="made" role="status">
      <h2>
        Copy it now. <em>We cannot show it again.</em>
      </h2>
      <p>
        {BRAND} keeps only a fingerprint of {name}. If you lose the key, revoke it and create
        another.
      </p>
      <code>{secret}</code>
      <div className="flex flex-wrap gap-2">
        <button className="btn" onClick={() => void copy(secret)}>
          {copied ? (
            <>
              <span className="size-4">
                <Check />
              </span>
              Copied
            </>
          ) : (
            "Copy key"
          )}
        </button>
        <button className="btn plain" onClick={onDone}>
          I have saved it
        </button>
      </div>
    </section>
  );
}
