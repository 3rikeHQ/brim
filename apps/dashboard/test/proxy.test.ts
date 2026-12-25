import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { proxy } from "../proxy";

afterEach(() => vi.unstubAllEnvs());

/** The headers the rewrite target receives, as Next records an override. */
function forwarded(path: string, headers: Record<string, string>) {
  const response = proxy(new NextRequest(`https://brim.test${path}`, { headers }));
  return (name: string) => response.headers.get(`x-middleware-request-${name}`);
}

const visitor = {
  cookie: "brim.session_token=abc",
  authorization: "Bearer abc",
  "x-brim-dashboard": "forged",
  "x-brim-client-ip": "6.6.6.6",
  "x-forwarded-for": "102.89.1.2, 10.0.0.1",
};

describe("proxy", () => {
  it.each(["/docs", "/docs/quickstart", "/_mintlify/x", "/mintlify-assets/a.js", "/api/request"])(
    "sends nothing about who is signed in to the docs at %s",
    (path) => {
      vi.stubEnv("INTERNAL_API_SECRET", "secret");
      const get = forwarded(path, visitor);
      for (const name of ["cookie", "authorization", "x-brim-dashboard", "x-brim-client-ip"]) {
        expect(get(name)).toBeNull();
      }
    },
  );

  it("adds the secret and Vercel's visitor address to sign-in requests", () => {
    vi.stubEnv("INTERNAL_API_SECRET", "secret");
    vi.stubEnv("VERCEL", "1");
    const get = forwarded("/api/auth/sign-in/email", visitor);
    expect(get("cookie")).toBe(visitor.cookie);
    expect(get("x-brim-dashboard")).toBe("secret");
    expect(get("x-brim-client-ip")).toBe("102.89.1.2");
  });

  it("drops what a visitor claims when not on Vercel", () => {
    vi.stubEnv("INTERNAL_API_SECRET", "");
    vi.stubEnv("VERCEL", "");
    const get = forwarded("/api/auth/get-session", visitor);
    expect(get("x-brim-dashboard")).toBeNull();
    expect(get("x-brim-client-ip")).toBeNull();
  });
});
