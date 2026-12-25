import { isIP } from "node:net";
import {
  ANALYTICS_WALLETS,
  SDK_LOG_CODES,
  SDK_LOG_LEVELS,
  SDK_LOG_LIMIT,
  type ConnectionDevice,
  type ConnectionSource,
  type SdkLogEntry,
} from "@brim/contracts";
import type pg from "pg";
import { z } from "zod";
import { transaction } from "./db.js";

export type LookupCountry = (ip: string) => string | undefined;
export type ConnectionInsightsOptions = {
  countryForIp?: LookupCountry;
  retainIpAddresses?: boolean;
};

export const IP_RETENTION_DAYS = 7;
export const LOG_RETENTION_DAYS = 30;
const MAX_LOG_REPORTS = 50;

export function deviceFromHeaders(agent: string, mobileHint?: string): ConnectionDevice {
  if (/\b(wv|instagram|webview)\b|FBAN\//i.test(agent)) return "webview";
  if (/ipad|tablet|kindle|silk/i.test(agent)) return "tablet";
  if (mobileHint === "?1" || /iphone|ipod|windows phone|mobile/i.test(agent)) return "mobile";
  if (/android/i.test(agent)) return "tablet";
  if (/windows|macintosh|linux|cros/i.test(agent) && /mozilla/i.test(agent)) return "desktop";
  return "unknown";
}

export function sourceOf(
  ip: string,
  agent: string,
  mobileHint: string | undefined,
  edgeCountry: string | undefined,
  lookup?: LookupCountry,
) {
  const address = isIP(ip) ? ip : null;
  // Cloudflare names the visitor's country itself; "XX" means it does not know.
  const country =
    edgeCountry && edgeCountry !== "XX" ? edgeCountry : address ? lookup?.(address) : undefined;
  return {
    address,
    device: deviceFromHeaders(agent, mobileHint),
    country: country && /^[A-Z]{2}$/.test(country) ? country : null,
  };
}

export async function loadSources(
  pool: pg.Pool,
  start: string,
  end: string,
  scope: { userId: string } | { projectId: string },
) {
  const scoped =
    "userId" in scope
      ? `exists (select 1 from projects p join memberships m on m.organization_id = p.organization_id
        where p.id = s.project_id and m.user_id = $3)`
      : "s.project_id = $3";
  const { rows } = await pool.query<ConnectionSource>(
    `select device, nullif(country, '') as country, sum(count)::float8 as count
     from project_connection_sources s
     where day between $1::date and $2::date and ${scoped}
     group by device, country`,
    [start, end, "userId" in scope ? scope.userId : scope.projectId],
  );
  return rows;
}

export const sdkLogs = z.strictObject({
  entries: z
    .array(
      z.strictObject({
        at: z.iso.datetime({ offset: true }),
        wallet: z
          .custom<SdkLogEntry["wallet"]>(
            (value) => typeof value === "string" && Object.hasOwn(ANALYTICS_WALLETS, value),
          )
          .optional(),
        level: z.enum(SDK_LOG_LEVELS),
        code: z.enum(SDK_LOG_CODES),
      }),
    )
    .min(1)
    .max(SDK_LOG_LIMIT),
});

export async function saveSdkLogs(
  pool: pg.Pool,
  projectId: string,
  source: "sdk" | "dashboard",
  origin: string | null,
  entries: SdkLogEntry[],
) {
  return transaction(pool, async (db) => {
    await db.query("select id from projects where id = $1 for no key update", [projectId]);
    const { rows } = await db.query<{ id: string }>(
      `insert into project_sdk_logs (project_id, source, origin, entries)
       values ($1, $2, $3, $4::jsonb) returning id::text as id`,
      [projectId, source, origin, JSON.stringify(entries)],
    );
    await db.query(
      `delete from project_sdk_logs where project_id = $1 and id < (
       select id from project_sdk_logs where project_id = $1 order by id desc offset $2 limit 1
       )`,
      [projectId, MAX_LOG_REPORTS - 1],
    );
    return rows[0]!;
  });
}

export async function pruneConnectionDetails(pool: pg.Pool) {
  await pool.query(
    "delete from project_connection_ips where created_at < now() - make_interval(days => $1)",
    [IP_RETENTION_DAYS],
  );
  await pool.query(
    "delete from project_sdk_logs where created_at < now() - make_interval(days => $1)",
    [LOG_RETENTION_DAYS],
  );
}
