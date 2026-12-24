import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Shell } from "./shell";
import "./dashboard.css";

export const metadata: Metadata = { title: "Dashboard", robots: { index: false } };

export default function DashboardLayout({ children }: { children: ReactNode }) {
  return <Shell>{children}</Shell>;
}
