import { describe, expect, it } from "vitest";
import { planProvenance } from "./provenance";

describe("planProvenance", () => {
  const ai = [
    { field: "role" as const, confirmedAt: null },
    { field: "results" as const, confirmedAt: null },
    { field: "actions" as const, confirmedAt: new Date() },
  ];
  const before = { role: "백엔드 리드", results: "지연 30% 감소", actions: "캐시 도입" };

  it("drops provenance of edited AI fields, including confirmed ones", () => {
    const after = { ...before, role: "백엔드 개발", actions: "Redis 캐시 도입" };
    expect(planProvenance(ai, before, after, new Set())).toEqual({ drop: ["role", "actions"], confirm: [] });
  });

  it("confirms only unchanged, unconfirmed drafts the user ticked", () => {
    const after = { ...before, role: "백엔드 개발" };
    const plan = planProvenance(ai, before, after, new Set(["role", "results", "actions"] as const));
    expect(plan).toEqual({ drop: ["role"], confirm: ["results"] });
  });

  it("treats null and empty string as the same value", () => {
    expect(planProvenance(ai, { role: null }, { role: "" }, new Set()).drop).toEqual([]);
  });
});
