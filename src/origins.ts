import { isIP } from "node:net";
import { ApiError } from "./errors.js";

const invalid = (message: string) => new ApiError(400, "INVALID_REQUEST", message);

export const isLocalhost = (hostname: string) =>
  hostname === "localhost" || hostname === "127.0.0.1";

/** Returns the exact origin, or throws. No paths, wildcards or suffix matching. */
export function canonicalOrigin(input: string, environment: string): string {
  let url: URL;
  try {
    url = new URL(input);
  } catch {
    throw invalid("Enter an origin such as https://app.example.com");
  }
  const bare = url.pathname === "/" && !url.search && !url.hash && !url.username && !url.password;
  if (!bare) throw invalid("An origin has no path, query or credentials");

  if (isLocalhost(url.hostname)) {
    if (environment !== "development") throw invalid("localhost is for development projects only");
    if (url.protocol !== "http:" && url.protocol !== "https:") throw invalid("Use http or https");
    return url.origin;
  }
  if (url.protocol !== "https:")
    throw invalid("Use an https address. Only localhost can use http, in a development project.");
  const host = url.hostname;
  // Ownership is proven with DNS, so the host must be a real domain name.
  if (isIP(host.replace(/^\[|\]$/g, "")) || !/^([a-z0-9-]+\.)+[a-z][a-z0-9-]+$/.test(host)) {
    throw invalid("Use a domain name");
  }
  return url.origin;
}
