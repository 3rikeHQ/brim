import { afterEach, describe, expect, it, vi } from "vitest";
import { removeDomain, updateProject } from "../app/dashboard/actions";

const incoming = new Headers({ cookie: "session=1", origin: "https://brim.test" });
const refresh = vi.hoisted(() => vi.fn());
vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ headers: async () => incoming }));
vi.mock("next/cache", () => ({ refresh }));

afterEach(() => {
  vi.unstubAllGlobals();
  refresh.mockClear();
});

const id = "00000000-0000-4000-8000-000000000000";
const answer = (status: number, body: object) =>
  vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status }));

describe("server actions", () => {
  it("never puts anything but an ID into an API address", async () => {
    const api = vi.fn();
    vi.stubGlobal("fetch", api);
    const result = await removeDomain(id, "../keys");
    expect(result.error?.status).toBe(404);
    expect(api).not.toHaveBeenCalled();
  });

  it("forwards the browser's cookie and origin, then refreshes", async () => {
    const api = answer(200, {});
    vi.stubGlobal("fetch", api);
    await updateProject(id, { name: "New", networks: ["testnet"] });
    const sent = api.mock.calls[0]![1].headers as Headers;
    expect(sent.get("cookie")).toBe("session=1");
    expect(sent.get("origin")).toBe("https://brim.test");
    expect(refresh).toHaveBeenCalledOnce();
  });

  it("shows the API's message for a refusal, and hides its failures", async () => {
    vi.stubGlobal("fetch", answer(403, { error: { message: "Your role does not allow this" } }));
    const refused = await updateProject(id, { name: "New", networks: ["testnet"] });
    expect(refused.error?.message).toBe("Your role does not allow this");
    vi.stubGlobal("fetch", answer(500, { error: { message: "stack trace" } }));
    const failed = await updateProject(id, { name: "New", networks: ["testnet"] });
    expect(failed.error?.message).not.toContain("stack trace");
    expect(refresh).not.toHaveBeenCalled();
  });
});
