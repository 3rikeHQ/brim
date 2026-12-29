import type { SdkLogEntry, SdkLogReport } from "@brim/contracts";
import { expect, it } from "vitest";
import { problems, summarize } from "../app/dashboard/projects/[id]/logs/reports";

const report = (id: string, ...codes: SdkLogEntry["code"][]): SdkLogReport => ({
  id,
  source: "sdk",
  origin: null,
  reportedAt: `2026-12-27T03:00:0${id}.000Z`,
  entries: codes.map((code) => ({
    at: "2026-12-27T03:00:00.000Z",
    level: code === "CONNECT_STARTED" ? "info" : code === "APPROVAL_EXPIRED" ? "error" : "warn",
    code,
    wallet: "varial",
  })),
});

it("tells problems apart from people changing their mind", () => {
  const canceled = summarize(report("1", "CONNECT_STARTED", "USER_CANCELED"));
  expect([canceled.kind, canceled.label]).toEqual(["canceled", "Canceled"]);
  const late = summarize(report("2", "CONNECT_STARTED", "APPROVAL_EXPIRED"));
  expect([late.kind, late.label]).toEqual(["problem", "Timed out"]);
  expect(summarize(report("3", "CONNECT_STARTED")).kind).toBe("other");
});

it("counts the same failure once, with its latest time", () => {
  const found = problems(
    [
      report("1", "APPROVAL_EXPIRED"),
      report("2", "USER_CANCELED"),
      report("3", "APPROVAL_EXPIRED"),
      report("4", "PROVIDER_UNAVAILABLE"),
    ].map(summarize),
  );
  expect(found.map(({ code, count }) => [code, count])).toEqual([
    ["APPROVAL_EXPIRED", 2],
    ["PROVIDER_UNAVAILABLE", 1],
  ]);
  expect(found[0]?.last).toBe("2026-12-27T03:00:03.000Z");
});
