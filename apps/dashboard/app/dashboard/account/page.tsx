import { getSession, request } from "../../server-api";
import { Account, type Device } from "./account-view";

export default async function Page() {
  const [now, all, linked] = await Promise.all([
    getSession(),
    request<Omit<Device, "here">[]>("/api/auth/list-sessions"),
    request<{ providerId: string }[]>("/api/auth/list-accounts"),
  ]);
  const here = now.data?.session.id;
  const devices = all.data
    ?.map(({ id, createdAt, userAgent }) => ({ id, createdAt, userAgent, here: id === here }))
    .sort((a, b) => Number(b.here) - Number(a.here) || b.createdAt.localeCompare(a.createdAt));
  // Someone who only ever used Google has no password to change.
  const passwordless = linked.data?.every((account) => account.providerId !== "credential");
  return <Account devices={devices} passwordless={passwordless} problem={all.error?.message} />;
}
