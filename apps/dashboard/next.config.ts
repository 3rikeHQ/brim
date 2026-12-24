import type { NextConfig } from "next";

const api = process.env.API_URL ?? "http://127.0.0.1:8787";

const config: NextConfig = {
  // Stops `next dev` writing agent instruction files into the repo.
  agentRules: false,
  experimental: { agentUpgrade: false },
  // Same-origin proxy keeps the session cookie first-party.
  async rewrites() {
    return [
      { source: "/api/auth/:path*", destination: `${api}/api/auth/:path*` },
      { source: "/v1/:path*", destination: `${api}/v1/:path*` },
    ];
  },
  async redirects() {
    return [{ source: "/projects/:id", destination: "/dashboard/projects/:id", permanent: false }];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "no-referrer" },
        ],
      },
    ];
  },
};

export default config;
