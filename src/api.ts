const local = ["localhost", "127.0.0.1"].includes(location.hostname);

// Through a tunnel, a phone cannot reach this machine's localhost, so the dev
// server forwards the API from the page's own address.
export const apiUrl: string = local
  ? import.meta.env.VITE_3RIKE_API_URL || "http://localhost:8787"
  : location.origin;

/** Names the address the wallet user is really on, not the project's localhost. */
export const metadata = local
  ? undefined
  : {
      name: "3rike Connect demo",
      description: "3rike Connect demo",
      url: location.origin,
      icons: [],
    };
