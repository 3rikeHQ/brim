"use client";

import { useState } from "react";
import { call } from "../../../../api";
import { Problem, useToast } from "../../../../ui";
import { disableProject, updateProject } from "../../../actions";
import { Networks } from "../../../networks";
import { Confirm, useWork } from "../../../shell";
import { useProject } from "../project";

export default function Settings() {
  const { project, manages } = useProject();
  const work = useWork();
  const say = useToast();
  const [name, setName] = useState(project.name);
  const [networks, setNetworks] = useState(project.networks);
  const [disabling, setDisabling] = useState(false);
  const [typed, setTyped] = useState("");
  const same =
    name.trim() === project.name &&
    [...networks].sort().join() === [...project.networks].sort().join();

  return (
    <div className="grid max-w-[620px] gap-16">
      <h1 className="-mb-10">Settings</h1>
      <form
        className="grid gap-7"
        onSubmit={(event) => {
          event.preventDefault();
          void work.run("save", async () => {
            await call(updateProject(project.id, { name: name.trim(), networks }));
            say("Settings saved");
          });
        }}
      >
        <label className="field">
          <span className="label">Project name</span>
          <input
            className="input"
            value={name}
            maxLength={100}
            disabled={!manages}
            onChange={(event) => setName(event.target.value)}
            required
          />
          <span className="hint">Your users see this name when they connect.</span>
        </label>
        <Networks value={networks} onChange={setNetworks} disabled={!manages} />
        {!disabling && <Problem text={work.error} onClose={work.clear} />}
        {manages && (
          <button
            className="btn justify-self-start"
            disabled={same || !name.trim() || !networks.length || !!work.busy}
          >
            {work.busy === "save" ? "Saving" : "Save changes"}
          </button>
        )}
      </form>

      {manages && (
        <section className="step">
          <h2>Disable this project</h2>
          <p>
            Wallet connection stops on every site that uses this project ID. You cannot turn a
            disabled project back on.
          </p>
          <button
            className="btn plain danger justify-self-start"
            onClick={() => {
              work.clear();
              setTyped("");
              setDisabling(true);
            }}
          >
            Disable project
          </button>
        </section>
      )}
      {disabling && (
        <Confirm
          title={`Disable ${project.name}?`}
          action="Disable for good"
          work={work}
          ready={typed.trim() === project.name}
          onClose={() => {
            work.clear();
            setDisabling(false);
          }}
          onConfirm={() =>
            void work.run("disable", async () => {
              await call(disableProject(project.id));
              setDisabling(false);
              say(`${project.name} is disabled`);
            })
          }
        >
          <p>Your users will not be able to connect a wallet. This cannot be undone.</p>
          <label className="field">
            <span className="label text-ink">Type the project name to go ahead</span>
            <input
              className="input"
              value={typed}
              autoComplete="off"
              onChange={(event) => setTyped(event.target.value)}
            />
          </label>
        </Confirm>
      )}
    </div>
  );
}
