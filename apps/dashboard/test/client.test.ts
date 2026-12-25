import { afterEach, describe, expect, it, vi } from "vitest";
import { auth } from "../app/api";
import { stepsOf } from "../app/dashboard/steps";

afterEach(() => vi.unstubAllGlobals());

const answer = (status: number, body: string) =>
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(body, { status })));

describe("sign-in errors", () => {
  it("keeps the code the sign-in screen acts on", async () => {
    answer(403, JSON.stringify({ code: "EMAIL_NOT_VERIFIED", message: "Email not verified" }));
    await expect(auth("sign-in/email", "POST", {})).rejects.toMatchObject({
      status: 403,
      code: "EMAIL_NOT_VERIFIED",
      message: "Email not verified",
    });
  });

  it("explains an answer that is not from the API", async () => {
    answer(502, "<html>");
    await expect(auth("get-session")).rejects.toThrow("The API did not answer");
  });
});

describe("set up steps", () => {
  it("counts phone wallets only after a relay test passes", () => {
    const done = (...args: Parameters<typeof stepsOf>) => stepsOf(...args).map((step) => step.done);
    expect(done(false)).toEqual([true, false, false, false]);
    expect(done(true, "origin_denied")).toEqual([true, true, true, false]);
    expect(done(true, "ok")).toEqual([true, true, true, true]);
  });
});
