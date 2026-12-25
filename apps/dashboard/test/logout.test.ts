import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GET } from "../app/logout/route";

afterEach(() => vi.unstubAllGlobals());

const visit = (headers: Record<string, string> = {}) =>
  GET(new NextRequest("https://brim.test/logout", { headers }));

describe("/logout", () => {
  it("does nothing when another site links to it", async () => {
    const api = vi.fn();
    vi.stubGlobal("fetch", api);
    const response = await visit({ "sec-fetch-site": "cross-site" });
    expect(response.status).toBe(303);
    expect(api).not.toHaveBeenCalled();
  });

  it("passes on the API's cleared cookie", async () => {
    const cleared = new Headers({ "set-cookie": "brim.session_token=; Max-Age=0" });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{}", { headers: cleared })));
    const response = await visit();
    expect(response.headers.get("set-cookie")).toContain("Max-Age=0");
  });

  it("says so when it could not sign out", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("down")));
    expect((await visit()).status).toBe(502);
  });
});
