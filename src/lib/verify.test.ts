import { describe, expect, it } from "vitest";
import { isGrounded, splitSegments } from "./verify";

describe("splitSegments", () => {
  it("splits sentences and lines and joins back exactly", () => {
    const text = "응답이 3.5배 빨라졌습니다. 장애가 없었다!\n\n두 번째 문단입니다";
    const segs = splitSegments(text);
    expect(segs.map((s) => s.trim())).toEqual(["응답이 3.5배 빨라졌습니다.", "장애가 없었다!", "두 번째 문단입니다"]);
    expect(segs.join("")).toBe(text);
  });
});

describe("isGrounded", () => {
  const sources = new Map([["E:1", "p95 응답시간이 820ms에서\n310ms로 줄었다."]]);
  const claim = { text: "", type: "수치", source: "E:1", quote: "820ms에서 310ms로", supported: true };
  it("accepts a quote present in the named source, ignoring whitespace", () => {
    expect(isGrounded(claim, sources)).toBe(true);
  });
  it("rejects unsupported, empty, altered, or wrongly attributed quotes", () => {
    expect(isGrounded({ ...claim, supported: false }, sources)).toBe(false);
    expect(isGrounded({ ...claim, quote: "" }, sources)).toBe(false);
    expect(isGrounded({ ...claim, quote: "820ms에서 210ms로" }, sources)).toBe(false);
    expect(isGrounded({ ...claim, source: "E:2" }, sources)).toBe(false);
  });
  it("finds the source when the model drops the prefix or keeps brackets", () => {
    expect(isGrounded({ ...claim, source: "1" }, sources)).toBe(true);
    expect(isGrounded({ ...claim, source: "[E:1]" }, sources)).toBe(true);
    expect(isGrounded({ ...claim, source: "2" }, sources)).toBe(false);
  });
  it("checks each sentence of a stitched quote", () => {
    const two = new Map([["E:1", "A를 했다. 중간 문장. B가 줄었다."]]);
    expect(isGrounded({ ...claim, quote: "A를 했다. B가 줄었다." }, two)).toBe(true);
    expect(isGrounded({ ...claim, quote: "A를 했다. C가 줄었다." }, two)).toBe(false);
  });
  it("checks each fragment of an ellipsis-joined quote", () => {
    expect(isGrounded({ ...claim, quote: "p95 응답시간이 ... 310ms로 줄었다." }, sources)).toBe(true);
    expect(isGrounded({ ...claim, quote: "p95 응답시간이 ... 210ms로 줄었다." }, sources)).toBe(false);
    expect(isGrounded({ ...claim, quote: "p95 응답시간이 [...] 310ms로" }, sources)).toBe(true);
    expect(isGrounded({ ...claim, quote: "p95 응답시간이 ..." }, sources)).toBe(false);
  });
});
