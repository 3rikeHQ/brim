import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { BRAND } from "./brand";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: `${BRAND}: wallet connection for Stellar apps`,
    template: `%s | ${BRAND}`,
  },
  description:
    "Add wallet connection and signing to your Stellar app, with a popup you can make your own.",
};

export const viewport: Viewport = { themeColor: "#0a0a0a" };

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" data-scroll-behavior="smooth">
      <head>
        <link
          rel="preload"
          href="/fonts/geist.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
