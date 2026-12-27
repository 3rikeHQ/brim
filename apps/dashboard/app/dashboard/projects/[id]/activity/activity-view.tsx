"use client";

import { useZone } from "../../../time";

export type Event = {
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
  "domain.added": "Site added",
  "domain.verified": "Site verified",
  "domain.revoked": "Site removed",
  "transport.updated": "Phone wallets changed",
  "transport.id_removed": "WalletConnect ID removed",
  "key.created": "Secret key created",
  "key.revoked": "Secret key revoked",
};

const dayOf = (at: string, zone?: string) => {
  const name = (date: Date) =>
    date.toLocaleDateString("en-US", {
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: zone,
    });
  const day = name(new Date(at));
  if (day === name(new Date())) return "Today";
  if (day === name(new Date(Date.now() - 86_400_000))) return "Yesterday";
  return day;
};

export function Activity({ activity }: { activity: Event[] }) {
  const zone = useZone();
  const days = new Map<string, Event[]>();
  for (const event of activity) {
    const day = dayOf(event.at, zone);
    days.set(day, [...(days.get(day) ?? []), event]);
  }

  return (
    <div className="grid gap-10">
      <h1 className="-mb-7">Activity</h1>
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
                  title={new Date(event.at).toLocaleString("en-US", { timeZone: zone })}
                >
                  {new Date(event.at).toLocaleTimeString("en-US", {
                    hour: "2-digit",
                    minute: "2-digit",
                    timeZone: zone,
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
