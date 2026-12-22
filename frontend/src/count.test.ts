import { expect, it } from "vitest";
import { charCount, missingChars } from "./count";

it("counts characters with and without whitespace, and bytes", () => {
  expect(charCount("가나 다\n라😀")).toEqual({ with_spaces: 7, without_spaces: 5, bytes: 12 });
  expect(charCount("API 3개.").bytes).toBe(8);
});

it("reports missing characters only below 90% of the limit, in the chosen unit", () => {
  expect(missingChars("가".repeat(89), 100, "with_spaces")).toBe(11);
  expect(missingChars("가".repeat(90), 100, "with_spaces")).toBe(0);
  expect(missingChars("가 ".repeat(89), 100, "without_spaces")).toBe(11);
  expect(missingChars("가".repeat(89), 200, "bytes")).toBe(22);
  expect(missingChars("가".repeat(90), 200, "bytes")).toBe(0);
});
