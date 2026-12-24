"use client";

import type { ConnectionDevice, ConnectionSource } from "@brim/contracts";
import Image from "next/image";
import { useId, useState } from "react";
import points from "./country-points.json";
import { formatCount } from "./report";

const countryNames = new Intl.DisplayNames(["en"], { type: "region" });
const anchors: Record<string, number[]> = points;
export const DEVICE_LABEL: Record<ConnectionDevice, string> = {
  desktop: "Desktop web",
  mobile: "Mobile web",
  tablet: "Tablet web",
  webview: "In-app browser",
  unknown: "Unknown device",
};
export const countryName = (country: string | null) =>
  country ? (countryNames.of(country) ?? country) : "Unknown location";
const sorted = <T extends string>(counts: Map<T, number>) =>
  [...counts].sort(([a, countA], [b, countB]) => countB - countA || a.localeCompare(b));
const attemptsLabel = (count: number) =>
  `${formatCount(count)} ${count === 1 ? "attempt" : "attempts"}`;

export function ConnectionSources({ sources }: { sources: ConnectionSource[] }) {
  const id = useId();
  const [selected, setSelected] = useState<string>();
  const devices = new Map<ConnectionDevice, number>();
  const countries = new Map<string, number>();
  let unknown = 0;
  let attempts = 0;
  for (const { device, country, count } of sources) {
    devices.set(device, (devices.get(device) ?? 0) + count);
    if (country) countries.set(country, (countries.get(country) ?? 0) + count);
    else unknown += count;
    attempts += count;
  }

  if (!attempts) {
    return (
      <section className="analytics-panel grid gap-2" aria-labelledby={id}>
        <h2 id={id}>Connection sources</h2>
        <p className="text-muted">
          Device and location data will appear with new wallet connections.
        </p>
      </section>
    );
  }
  const ranked = sorted(countries);
  const active = selected && countries.has(selected) ? selected : undefined;

  return (
    <div className="analytics-breakdown">
      <section className="analytics-panel grid content-start gap-4" aria-labelledby={id}>
        <header>
          <h2 id={id}>Connection locations</h2>
          <p className="text-sm text-muted">Approximate country from the connection’s IP address</p>
        </header>
        {ranked.length ? (
          <>
            <div className="analytics-world">
              <Image
                src="/connection-world.png"
                width={1200}
                height={600}
                alt=""
                sizes="(min-width: 850px) 650px, 95vw"
              />
              {ranked.flatMap(([country, count]) => {
                const point = anchors[country];
                if (!point) return [];
                return (
                  <button
                    key={country}
                    type="button"
                    className="analytics-pin"
                    style={{ left: `${point[0]}%`, top: `${point[1]}%` }}
                    aria-pressed={active === country}
                    aria-label={`${countryName(country)}, ${attemptsLabel(count)}`}
                    onClick={() => setSelected(active === country ? undefined : country)}
                  />
                );
              })}
            </div>
            {active && (
              <p className="text-sm" role="status">
                {countryName(active)} · {attemptsLabel(countries.get(active)!)}
              </p>
            )}
            <details>
              <summary className="cursor-pointer text-sm text-muted">View all countries</summary>
              <ul className="mt-3 grid gap-2">
                {ranked.map(([country, count]) => (
                  <li key={country} className="flex justify-between gap-4 text-sm">
                    <span>{countryName(country)}</span>
                    <span className="text-muted tabular-nums">{formatCount(count)}</span>
                  </li>
                ))}
              </ul>
            </details>
          </>
        ) : (
          <p className="text-sm text-muted">No country information for this date range.</p>
        )}
        {unknown > 0 && (
          <p className="text-xs text-muted">{attemptsLabel(unknown)} with unknown location</p>
        )}
        <p className="text-xs text-muted">Map data from Natural Earth</p>
      </section>
      <section className="analytics-panel grid content-start gap-4" aria-label="Connection devices">
        <h2>Connection devices</h2>
        <ul className="grid gap-4">
          {sorted(devices).map(([device, count]) => (
            <li key={device} className="grid gap-1.5">
              <div className="flex justify-between gap-3 text-sm">
                <span>{DEVICE_LABEL[device]}</span>
                <span className="text-muted tabular-nums">{formatCount(count)}</span>
              </div>
              <div className="analytics-wallet-track" aria-hidden="true">
                <div style={{ width: `${(count / attempts) * 100}%` }} />
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
