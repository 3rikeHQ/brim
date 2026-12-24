import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { BRAND } from "./brand";
import "./globals.css";

// Social cards need absolute image URLs. NEXT_PUBLIC_SITE_URL overrides this for another host.
const site = process.env.NEXT_PUBLIC_SITE_URL ?? "https://brim.3rike.com";

export const metadata: Metadata = {
  metadataBase: new URL(site),
  applicationName: BRAND,
  // No title or description here: each page's own are copied into its card.
  openGraph: { type: "website", siteName: BRAND, locale: "en_US" },
  twitter: { card: "summary_large_image" },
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
