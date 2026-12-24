import { fileURLToPath } from "node:url";
import { defineConfig, searchForWorkspaceRoot } from "vite";

const page = (name: string) => fileURLToPath(new URL(name, import.meta.url));

export default defineConfig({
  // The SDK is linked from a sibling folder with its own node_modules. One copy of each.
  resolve: { dedupe: ["react", "react-dom", "@stellar/stellar-sdk"] },
  build: { rolldownOptions: { input: [page("./index.html"), page("./react.html")] } },
  server: {
    fs: { allow: [searchForWorkspaceRoot(process.cwd()), page("../3rike-connect-sdk")] },
    // Lets a phone reach the dev server through an HTTPS tunnel.
    allowedHosts: [".trycloudflare.com", ".ngrok-free.app", ".ngrok-free.dev", ".ngrok.app"],
    // Only the SDK's public routes, never sign-in or the dashboard API. The demo project
    // allows localhost, so forwarded requests are presented as coming from there.
    proxy: {
      "/v1/sdk": { target: "http://localhost:8787", headers: { origin: "http://localhost:5173" } },
    },
  },
});
