import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "SDK logs",
  description: "Connection reports sent from your app's wallet popup.",
};

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
