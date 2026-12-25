import type { NextConfig } from "next";

const api = process.env.API_URL ?? "http://127.0.0.1:8787";

// The docs are a Mintlify site (the brim-docs repository), served here under /docs.
const mintlify = "3rike";
const docsRewrites = mintlify
  ? ["/_mintlify/:path*", "/api/request", "/docs", "/docs/:path*", "/mintlify-assets/:path+"].map(
      (source) => ({
        source,
        destination: `https://${mintlify}.mintlify.site${
          source === "/api/request" ? "/_mintlify/api/request" : source
        }`,
      }),
    )
  : [];

const config: NextConfig = {
  // Stops `next dev` writing agent instruction files into the repo.
  agentRules: false,
  experimental: { agentUpgrade: false },
  // Same-origin proxy keeps the session cookie first-party.
  async rewrites() {
    return {
      // Before the filesystem, so the proxy wins over app/docs.
      beforeFiles: docsRewrites,
      afterFiles: [{ source: "/api/auth/:path*", destination: `${api}/api/auth/:path*` }],
      fallback: [],
    };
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
      {
        // Our own pages. The docs send Mintlify's policy instead.
        source: "/((?!docs|_mintlify|mintlify-assets|api/request).*)",
        headers: [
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
