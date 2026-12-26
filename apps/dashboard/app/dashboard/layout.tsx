import type { Metadata } from "next";
import type { ReactNode } from "react";
import { BRAND } from "../brand";
import { getSession, request } from "../server-api";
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
  // An API without this route, or with no Google credentials, leaves the button out.
  const methods = email ? null : await request<{ google: boolean }>("/internal/sign-in-methods");
  return (
    <Shell email={email} problem={error?.message} google={methods?.data?.google}>
      {email ? children : null}
    </Shell>
  );
}
