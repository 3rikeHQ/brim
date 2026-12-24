import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Project analytics",
  description: "How often wallets connect to this project, and from where.",
};

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
