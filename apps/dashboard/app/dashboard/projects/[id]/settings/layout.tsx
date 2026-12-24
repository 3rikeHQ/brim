import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Settings",
  description: "This project's name, networks and other settings.",
};

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
