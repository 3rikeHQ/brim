import type { NextConfig } from "next";

const api = process.env.API_URL ?? "http://127.0.0.1:8787";

const docs = "https://docs.getbrim.xyz";

const config: NextConfig = {
  // Stops `next dev` writing agent instruction files into the repo.
  agentRules: false,
  experimental: { agentUpgrade: false },
  // Same-origin proxy keeps the session cookie first-party.
  async rewrites() {
    return {
      afterFiles: [{ source: "/api/auth/:path*", destination: `${api}/api/auth/:path*` }],
    };
  },
  async redirects() {
    return [
      { source: "/projects/:id", destination: "/dashboard/projects/:id", permanent: false },
      // The docs were once served here.
      { source: "/docs", destination: docs, permanent: false },
      { source: "/docs/:path*", destination: `${docs}/:path*`, permanent: false },
    ];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "no-referrer" },
          {
            key: "Content-Security-Policy",
            value: "frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'",
          },
        ],
      },
    ];
  },
};

export default config;
