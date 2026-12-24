import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Analytics",
  description: "Connection trends, wallets, devices and countries across your projects.",
};

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
