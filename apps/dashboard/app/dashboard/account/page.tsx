import { getSession, request } from "../../server-api";
import { Account, type Device } from "./account-view";

export default async function Page() {
  const [now, all] = await Promise.all([
    getSession(),
    request<Omit<Device, "here">[]>("/api/auth/list-sessions"),
  ]);
  const here = now.data?.session.id;
  const devices = all.data
    ?.map(({ id, createdAt, userAgent }) => ({ id, createdAt, userAgent, here: id === here }))
    .sort((a, b) => Number(b.here) - Number(a.here) || b.createdAt.localeCompare(a.createdAt));
  return <Account devices={devices} problem={all.error?.message} />;
}
