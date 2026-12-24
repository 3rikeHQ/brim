import type { ReactNode } from "react";
import Link from "next/link";
import "./globals.css";

export const metadata = { title: "3rike Connect dashboard" };

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="mx-auto max-w-2xl p-4">
        <header className="mb-6 border-b border-neutral-300 pb-3">
          <Link href="/" className="text-lg font-semibold">
            3rike Connect
          </Link>
        </header>
        <main>{children}</main>
      </body>
    </html>
  );
}
