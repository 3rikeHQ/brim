import type { Metadata } from "next";
import type { ReactNode } from "react";
import { BRAND } from "../brand";
import { getSession } from "../server-api";
import { Shell } from "./shell";
import "./dashboard.css";

export const metadata: Metadata = {
  title: { default: "Dashboard", template: `%s | ${BRAND}` },
  description: `Manage your ${BRAND} projects, keys and wallet connections.`,
  robots: { index: false },
};

export default async function DashboardLayout({ children }: { children: ReactNode }) {
  const { data, error } = await getSession();
  const email = data?.user.email;
  return (
    <Shell email={email} problem={error?.message}>
      {email ? children : null}
    </Shell>
  );
}
