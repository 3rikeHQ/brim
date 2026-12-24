"use client";

import { useCallback } from "react";
import { api } from "../../../../api";
import { Loading, Problem } from "../../../../ui";
import { useLoad } from "../../../shell";
import { useProject } from "../project";

type Event = {
  id: string;
  action: string;
  at: string;
  actorType: "key" | "person";
  actor: string | null;
};

const ACTION: Record<string, string> = {
  "project.created": "Project created",
  "project.updated": "Settings changed",
  "project.disabled": "Project disabled",
  "transport.updated": "Phone wallets changed",
  "transport.id_removed": "WalletConnect ID removed",
  "domain.added": "Site added",
  "domain.verified": "Site verified",
  "domain.revoked": "Site removed",
  "key.created": "Secret key created",
  "key.revoked": "Secret key revoked",
};

const dayOf = (at: string) => {
  const day = new Date(at).toDateString();
  if (day === new Date().toDateString()) return "Today";
  if (day === new Date(Date.now() - 86_400_000).toDateString()) return "Yesterday";
  return new Date(at).toLocaleDateString(undefined, {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
};

export default function Activity() {
  const { base } = useProject();
  const { data, error } = useLoad(
    useCallback(() => api<{ activity: Event[] }>(`${base}/activity`), [base]),
  );
  if (!data) return error ? <Problem text={error.message} /> : <Loading>Reading the log</Loading>;

  const days = new Map<string, Event[]>();
  for (const event of data.activity) {
    const day = dayOf(event.at);
    days.set(day, [...(days.get(day) ?? []), event]);
  }

  return (
    <div className="grid gap-10">
      {error && <Problem text={error.message} />}
      <p className="max-w-[56ch] text-muted">
        The last 50 changes to this project, by people and by secret keys.
      </p>
      {[...days].map(([day, events]) => (
        <section key={day}>
          <h2 className="mb-3 !text-base text-muted">{day}</h2>
          <ul className="rows">
            {events.map((event) => (
              <li key={event.id} className="row event">
                <b>{ACTION[event.action] ?? event.action}</b>
                <span className="text-sm break-all text-muted">
                  {event.actorType === "key" && "Key: "}
                  {event.actor ?? "A deleted account"}
                </span>
                <time
                  className="text-right text-sm text-muted tabular-nums"
                  dateTime={event.at}
                  title={new Date(event.at).toLocaleString()}
                >
                  {new Date(event.at).toLocaleTimeString(undefined, {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </time>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
