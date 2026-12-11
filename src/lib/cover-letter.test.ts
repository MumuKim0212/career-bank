import { describe, expect, it } from "vitest";
import { UNVERIFIED, applyClaims, charCount, missingChars } from "./cover-letter";

describe("charCount", () => {
  it("counts with and without whitespace", () => {
    expect(charCount("가나 다\n라")).toEqual({ withSpaces: 6, withoutSpaces: 4 });
  });
});

describe("missingChars", () => {
  it("reports the gap only below 90% of the limit", () => {
    expect(missingChars("가".repeat(80), 100)).toBe(20);
    expect(missingChars("가".repeat(90), 100)).toBe(0);
  });
});

describe("applyClaims", () => {
  const text = "동시 접속 5천 명, 응답 30% 개선, 장애 0건";
  it("keeps correct, swaps exact values, masks the rest", () => {
    expect(
      applyClaims(text, [
        { claim: "5천 명", status: "correct", exactValue: null },
        { claim: "30%", status: "exact_value", exactValue: "28%" },
        { claim: "0건", status: "unconfirmed", exactValue: null },
      ]),
    ).toBe(`동시 접속 5천 명, 응답 28% 개선, 장애 ${UNVERIFIED}`);
  });
  it("masks narrative_only and unknown", () => {
    expect(applyClaims("30% 개선", [{ claim: "30%", status: "narrative_only", exactValue: null }])).toBe(`${UNVERIFIED} 개선`);
  });
});
