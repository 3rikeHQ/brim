"use client";

import type { ConnectionAnalytics, ConnectionReport } from "@brim/contracts";
import { usePathname, useRouter } from "next/navigation";
import { useTransition } from "react";

const LABEL = {
  connected: "Connected",
  abandoned: "Canceled or declined",
  failed: "Failed",
} satisfies Record<ConnectionReport["outcome"], string>;
const OUTCOMES = Object.keys(LABEL) as ConnectionReport["outcome"][];

const dateLabel = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});
const number = new Intl.NumberFormat("en-US");
const percent = new Intl.NumberFormat("en-US", { style: "percent", maximumFractionDigits: 1 });
export const formatCount = (count: number) => number.format(count);
const emptyCounts = () => ({ connected: 0, abandoned: 0, failed: 0 });
export type Counts = ReturnType<typeof emptyCounts>;
export const total = ({ connected, abandoned, failed }: Counts) => connected + abandoned + failed;
export const connectionRate = (counts: Counts) => {
  const attempts = total(counts);
  return attempts ? percent.format(counts.connected / attempts) : "—";
};

/** The range lives in the address, so the server knows which one to read. */
export function AnalyticsRange({ days }: { days: ConnectionAnalytics["days"] }) {
  const router = useRouter();
  const path = usePathname();
  const [waiting, start] = useTransition();
  return (
    <label className="field">
      <span className="label">Date range</span>
      <select
        className="input"
        value={days}
        aria-busy={waiting}
        onChange={(event) => {
          const next = event.target.value === "30" ? `${path}?days=30` : path;
          start(() => router.replace(next, { scroll: false }));
        }}
      >
        <option value="7">Last 7 days</option>
        <option value="30">Last 30 days</option>
      </select>
    </label>
  );
}

export function AnalyticsResults({ data }: { data: ConnectionAnalytics }) {
  const summary = emptyCounts();
  const byDay = new Map<string, Counts>();
  const byWallet = new Map<ConnectionReport["wallet"], Counts>();
  const start = Date.parse(data.start);
  for (const { day, wallet, outcome, count } of data.counts) {
    const daily = byDay.get(day) ?? emptyCounts();
    const walletCounts = byWallet.get(wallet) ?? emptyCounts();
    daily[outcome] += count;
    walletCounts[outcome] += count;
    summary[outcome] += count;
    byDay.set(day, daily);
    byWallet.set(wallet, walletCounts);
  }
  const daily = Array.from({ length: data.days }, (_, index) => {
    const date = new Date(start + index * 86_400_000);
    const day = date.toISOString().slice(0, 10);
    return { day, label: dateLabel.format(date), counts: byDay.get(day) ?? emptyCounts() };
  });
  const peak = Math.max(...daily.map(({ counts }) => total(counts)));
  const step = Math.max(1, Math.ceil(peak / 4));
  const max = 4 * step;
  const wallets = [...byWallet].sort(
    ([left, a], [right, b]) => total(b) - total(a) || left.localeCompare(right),
  );

  return (
    <>
      <dl className="analytics-metrics">
        {[
          ["Reported attempts", number.format(total(summary))],
          ["Connected", number.format(summary.connected)],
          ["Connection rate", connectionRate(summary)],
          ["Failed", number.format(summary.failed)],
        ].map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <div className="analytics-breakdown">
        <section className="analytics-panel grid content-start gap-4" aria-labelledby="daily-title">
          <header>
            <h3 id="daily-title">Connection activity</h3>
            <p className="text-sm text-muted">Daily outcomes in UTC</p>
          </header>
          <div aria-hidden="true" className="grid gap-2">
            <div className="analytics-plot">
              <div className="analytics-scale">
                {[4, 3, 2, 1, 0].map((tick) => (
                  <span key={tick}>{number.format(tick * step)}</span>
                ))}
              </div>
              <div className="analytics-chart">
                {daily.map(({ day, label, counts }) => (
                  <div
                    key={day}
                    className="analytics-bar"
                    title={`${label}: ${OUTCOMES.map((outcome) => `${LABEL[outcome]} ${number.format(counts[outcome])}`).join(", ")}`}
                  >
                    {[...OUTCOMES].reverse().map((outcome) => (
                      <span
                        key={outcome}
                        data-outcome={outcome}
                        style={{ height: `${(counts[outcome] / max) * 100}%` }}
                      />
                    ))}
                  </div>
                ))}
              </div>
              <div className="analytics-dates flex justify-between text-sm text-muted">
                <span>{daily[0]?.label}</span>
                <span>{daily.at(-1)?.label}</span>
              </div>
            </div>
            <ul className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
              {OUTCOMES.map((outcome) => (
                <li key={outcome} className="flex items-center gap-2">
                  <span className="analytics-swatch" data-outcome={outcome} /> {LABEL[outcome]}
                </li>
              ))}
            </ul>
          </div>
          <details>
            <summary className="cursor-pointer text-sm text-muted">View daily counts</summary>
            <CountsTable
              label="Day (UTC)"
              rows={daily.map(({ label, counts }) => [label, counts])}
            />
          </details>
        </section>
        <section
          className="analytics-panel grid content-start gap-4"
          aria-labelledby="wallets-title"
        >
          <h3 id="wallets-title">Wallet breakdown</h3>
          <CompareWallets wallets={wallets} names={data.walletNames} attempts={total(summary)} />
          <details>
            <summary className="cursor-pointer text-sm text-muted">View outcomes by wallet</summary>
            <CountsTable
              label="Wallet"
              rows={wallets.map(([wallet, counts]) => [data.walletNames[wallet], counts])}
            />
          </details>
        </section>
      </div>
    </>
  );
}

function CompareWallets({
  wallets,
  names,
  attempts,
}: {
  wallets: [ConnectionReport["wallet"], Counts][];
  names: ConnectionAnalytics["walletNames"];
  attempts: number;
}) {
  return (
    <ul className="grid gap-4">
      {wallets.map(([wallet, counts]) => (
        <li className="grid gap-1.5" key={wallet}>
          <div className="flex justify-between gap-3 text-sm">
            <span>{names[wallet]}</span>
            <span className="text-muted tabular-nums">{number.format(total(counts))}</span>
          </div>
          <div className="analytics-wallet-track" aria-hidden="true">
            <div style={{ width: `${(total(counts) / attempts) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

function CountsTable({ label, rows }: { label: string; rows: [string, Counts][] }) {
  return (
    <div
      className="overflow-x-auto"
      tabIndex={0}
      role="region"
      aria-label={`Counts by ${label.toLowerCase()}`}
    >
      <table className="analytics-table">
        <thead>
          <tr>
            <th scope="col">{label}</th>
            <th scope="col">Attempts</th>
            {OUTCOMES.map((outcome) => (
              <th key={outcome} scope="col">
                {LABEL[outcome]}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(([name, counts]) => (
            <tr key={name}>
              <th scope="row">{name}</th>
              <td>{number.format(total(counts))}</td>
              {OUTCOMES.map((outcome) => (
                <td key={outcome}>{number.format(counts[outcome])}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
