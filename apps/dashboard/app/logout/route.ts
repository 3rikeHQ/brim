import { NextResponse, type NextRequest } from "next/server";

const API = process.env.API_URL ?? "http://127.0.0.1:8787";

/** Visiting /logout signs out, then shows the sign-in screen. */
export async function GET(request: NextRequest) {
  const done = NextResponse.redirect(new URL("/dashboard", request.url), 303);
  // Only our own pages and a typed address. Otherwise any site could sign people out.
  const from = request.headers.get("sec-fetch-site");
  if (from && from !== "same-origin" && from !== "none") return done;

  const headers = new Headers({
    cookie: request.headers.get("cookie") ?? "",
    origin: request.nextUrl.origin,
    "content-type": "application/json",
  });
  const secret = process.env.INTERNAL_API_SECRET;
  if (secret) headers.set("x-brim-dashboard", secret);
  const response = await fetch(`${API}/api/auth/sign-out`, {
    method: "POST",
    headers,
    body: "{}",
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  }).catch(() => null);
  if (!response?.ok) {
    return new NextResponse("Could not sign you out. Try again in a moment.", { status: 502 });
  }
  for (const cookie of response.headers.getSetCookie()) done.headers.append("set-cookie", cookie);
  return done;
}
