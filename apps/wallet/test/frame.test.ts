import { afterEach, describe, expect, it, vi } from "vitest";
import { frame } from "../api/frame";

afterEach(() => vi.unstubAllGlobals());

const ask = (project: string, site: string) =>
  frame(new Request(`https://wallet.test/frame?${new URLSearchParams({ project, site })}`));
const policy = (response: Response) => response.headers.get("content-security-policy");

describe("frame", () => {
  /** The API: `sites` empty means the project lists none, so it takes every origin. */
  const api = (sites: string[]) =>
    vi.fn(async (_url: string, init: { headers: { origin: string } }) => {
      const taken = !sites.length || sites.includes(init.headers.origin);
      return new Response("{}", { status: taken ? 200 : 403 });
    });
  const refused = async (response: Response) =>
    expect(await response.text()).toContain("<body data-unlisted>");

  it("lets a listed site frame the wallet", async () => {
    vi.stubGlobal("fetch", api(["https://app.example"]));
    const response = await ask("brim_proj_x", "https://app.example");
    expect(policy(response)).toContain("frame-ancestors https://app.example");
    expect(await response.text()).not.toContain("data-unlisted");
  });

  it("gives no wallet to an unlisted site, or when the project lists none", async () => {
    vi.stubGlobal("fetch", api(["https://app.example"]));
    await refused(await ask("brim_proj_x", "https://evil.example"));
    vi.stubGlobal("fetch", api([]));
    await refused(await ask("brim_proj_x", "https://app.example"));
    vi.stubGlobal("fetch", async () => {
      throw new Error("down");
    });
    await refused(await ask("brim_proj_x", "https://app.example"));
  });

  it.each([
    ["brim_proj_x", "https://app.example; script-src *"],
    ["brim_proj_x", "https://app.example/path"],
    ["brim_proj_x", "http://app.example"],
    ["../../other", "https://app.example"],
  ])("never asks or allows for %s at %s", async (project, site) => {
    const calls = vi.fn();
    vi.stubGlobal("fetch", calls);
    const response = await ask(project, site);
    expect(await response.text()).toContain("<body data-unlisted>");
    expect(policy(response)).toContain("frame-ancestors *");
    expect(calls).not.toHaveBeenCalled();
  });
});
