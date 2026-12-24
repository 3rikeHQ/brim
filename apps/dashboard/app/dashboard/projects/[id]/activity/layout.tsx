import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Activity",
  description: "Recent changes and relay activity for this project.",
};

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
