import { expect, it } from "vitest";
import type { CoverLetter } from "./api";
import { answerRows, period, splitNumbers } from "./text";

it("writes a period, with the second year only when it differs", () => {
  expect(period("2024-03", "2024-06")).toBe("2024.03–06");
  expect(period("2023-11", "2024-02")).toBe("2023.11–2024.02");
  expect(period("2024-09", "2024-09")).toBe("2024.09");
  expect(period("2024-09", null)).toBe("2024.09–");
  expect(period(null, null)).toBe("기간 미입력");
});

it("cuts a text at whole numbers only", () => {
  expect(splitNumbers("13명 중 3명, 1.8초", ["3명", "1.8초"])).toEqual(["13명 중 ", "3명", ", ", "1.8초", ""]);
  expect(splitNumbers("3명", [])).toEqual(["3명"]);
});

it("turns a checked answer into rows", () => {
  const claim = { text: "t", source: "[E:1]", quote: "q", supported: true };
  const cover = {
    content: "가.\n\n다. 라.",
    selection: { selected: ["E:1", "S:2"] },
    verification: [
      { text: "가.", grounded: true, claims: [claim, claim] },
      { text: "나.", grounded: false, claims: [], decision: "delete" },
      { text: "다.", grounded: true, claims: [] },
      { text: "라.", grounded: false, claims: [{ ...claim, source: "2", quote: "p" }, { ...claim, source: "", quote: "", supported: false }] },
    ],
  } as unknown as CoverLetter;
  expect(answerRows(cover).map(({ kind, starts, quotes }) => ({ kind, starts, quotes }))).toEqual([
    { kind: "ok", starts: false, quotes: [["q", "E:1"]] },
    { kind: "done", starts: false, quotes: [] },
    { kind: "none", starts: true, quotes: [] },
    { kind: "bad", starts: false, quotes: [["p", "S:2"]] },
  ]);
});
