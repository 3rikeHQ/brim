"use server";

import type { ConnectionIpSample, ProjectEnvironment, ProjectNetwork } from "@brim/contracts";
import { refresh } from "next/cache";
import { request, type Result } from "../server-api";

/*
 * What the dashboard can change. Each action is a public endpoint, so there is one for each
 * thing it may do, never a general one. IDs are checked before they go into an address, and
 * the API checks the session and everything else.
 */
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

async function act<T>(
  ids: string[],
  path: string,
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE",
  body?: object,
): Promise<Result<T>> {
  if (!ids.every((id) => typeof id === "string" && UUID.test(id))) {
    return { error: { status: 404, message: "Not found" } };
  }
  const result = await request<T>(path, method, body);
  // Sends the page back re-rendered along with the answer.
  if (!result.error && method !== "GET") refresh();
  return result;
}

export async function createTeam(name: string) {
  return act<{ id: string }>([], "/internal/organizations", "POST", { name });
}

export async function createProject(
  team: string,
  project: { name: string; environment: ProjectEnvironment; networks: ProjectNetwork[] },
) {
  return act<{ id: string }>([team], `/internal/organizations/${team}/projects`, "POST", project);
}

export async function updateProject(
  id: string,
  changes: { name: string; networks: ProjectNetwork[] },
) {
  return act([id], `/internal/projects/${id}`, "PATCH", changes);
}

export async function disableProject(id: string) {
  return act([id], `/internal/projects/${id}/disable`, "POST");
}

type Challenge = { name: string; value: string; expiresAt: string };

export async function addDomain(id: string, origin: string) {
  return act<{ id: string; challenge: Challenge | null }>(
    [id],
    `/internal/projects/${id}/domains`,
    "POST",
    { origin },
  );
}

export async function verifyDomain(id: string, domain: string) {
  return act([id, domain], `/internal/projects/${id}/domains/${domain}/verify`, "POST");
}

export async function removeDomain(id: string, domain: string) {
  return act([id, domain], `/internal/projects/${id}/domains/${domain}`, "DELETE");
}

export async function saveTransport(
  id: string,
  settings: { enabled: boolean; walletConnectProjectId?: string; revision: number },
) {
  return act([id], `/internal/projects/${id}/transport-config`, "PUT", settings);
}

export async function removeWalletConnectId(id: string) {
  return act([id], `/internal/projects/${id}/transport-config/walletconnect-id`, "DELETE");
}

export async function createKey(id: string, name: string) {
  return act<{ name: string; secret: string }>([id], `/internal/projects/${id}/keys`, "POST", {
    name,
  });
}

export async function revokeKey(id: string, key: string) {
  return act([id, key], `/internal/projects/${id}/keys/${key}`, "DELETE");
}

export async function uploadLogs(id: string, entries: unknown[]) {
  return act<{ id: string }>([id], `/internal/projects/${id}/logs`, "POST", { entries });
}

/** Read only when someone opens the list, so the addresses are not in every page. */
export async function recentIps(id: string) {
  return act<{ samples: ConnectionIpSample[] }>(
    [id],
    `/internal/projects/${id}/analytics/ip-addresses`,
    "GET",
  );
}
