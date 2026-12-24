import type { Metadata } from "next";
import type { ReactNode } from "react";
import { BRAND } from "../brand";
import { Shell } from "./shell";
import "./dashboard.css";

export const metadata: Metadata = {
  title: { default: "Dashboard", template: `%s | ${BRAND}` },
  description: `Manage your ${BRAND} projects, keys and wallet connections.`,
  robots: { index: false },
};

export default function DashboardLayout({ children }: { children: ReactNode }) {
  return <Shell>{children}</Shell>;
}
