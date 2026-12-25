import { NextResponse, type NextRequest } from "next/server";

// The browser calls sign-in itself, through Next's rewrite to the API. The API answers only
// with this secret, added here on our server, so no browser ever holds it. Pages and server
// actions call the API with server-api.ts, which adds it too.
export function proxy(request: NextRequest) {
  const headers = new Headers(request.headers);
  // Never pass on what a visitor sent under these names.
  headers.delete("x-brim-dashboard");
  headers.delete("x-brim-client-ip");

  // Everything else here is rewritten to Mintlify, which must not see who is signed in.
  if (!request.nextUrl.pathname.startsWith("/api/auth/")) {
    headers.delete("cookie");
    headers.delete("authorization");
    return NextResponse.next({ request: { headers } });
  }

  const secret = process.env.INTERNAL_API_SECRET;
  if (secret) headers.set("x-brim-dashboard", secret);
  // Lets the API limit sign-ins per visitor rather than per proxy. Only Vercel's value is
  // used, because Vercel overwrites whatever a visitor claims.
  const visitor = process.env.VERCEL && request.headers.get("x-forwarded-for")?.split(",")[0];
  if (visitor) headers.set("x-brim-client-ip", visitor.trim());
  return NextResponse.next({ request: { headers } });
}

// Keep the docs paths in step with the rewrites in next.config.ts.
export const config = {
  matcher: [
    "/api/auth/:path*",
    "/api/request",
    "/docs/:path*",
    "/_mintlify/:path*",
    "/mintlify-assets/:path*",
  ],
};
