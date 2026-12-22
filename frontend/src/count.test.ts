import { expect, it } from "vitest";
import { charCount, missingChars } from "./count";

it("counts characters with and without whitespace", () => {
  expect(charCount("가나 다\n라😀")).toEqual({ withSpaces: 7, withoutSpaces: 5 });
});

it("reports missing characters only below 90% of the limit", () => {
  expect(missingChars("가".repeat(89), 100)).toBe(11);
  expect(missingChars("가".repeat(90), 100)).toBe(0);
});
