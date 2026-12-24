import { NextResponse, type NextRequest } from "next/server";

// The API answers the dashboard's routes only when this secret comes with them. It is added
// here, on our server, so no browser ever holds it. Next's rewrites then forward the request.
export function proxy(request: NextRequest) {
  const headers = new Headers(request.headers);
  // Never pass on what a visitor sent under these names.
  headers.delete("x-brim-dashboard");
  headers.delete("x-brim-client-ip");
  const secret = process.env.INTERNAL_API_SECRET;
  if (secret) headers.set("x-brim-dashboard", secret);
  // Lets the API limit sign-ins per visitor rather than per proxy. Only Vercel's value is
  // used, because Vercel overwrites whatever a visitor claims.
  const visitor = process.env.VERCEL && request.headers.get("x-forwarded-for")?.split(",")[0];
  if (visitor) headers.set("x-brim-client-ip", visitor.trim());
  return NextResponse.next({ request: { headers } });
}

export const config = { matcher: ["/internal/:path*", "/api/auth/:path*"] };
