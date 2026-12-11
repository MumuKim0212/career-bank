import { describe, expect, it } from "vitest";
import { extractNumbers, unsupportedNumbers } from "./numbers";

describe("extractNumbers", () => {
  it("keeps units and dedupes", () => {
    expect(extractNumbers("응답 시간 30% 단축, 1,200명 사용, 30% 개선")).toEqual(["30%", "1,200명"]);
  });
  it("returns empty for text without numbers", () => {
    expect(extractNumbers("결제 모듈을 리팩터링했다")).toEqual([]);
  });
});

describe("unsupportedNumbers", () => {
  const source = "주문 API 응답 시간을 30 % 줄였고 사용자 1200명이 썼다";
  it("accepts numbers present in the source despite spacing and commas", () => {
    expect(unsupportedNumbers("응답 시간 30% 단축, 1,200명 사용", [source])).toEqual([]);
  });
  it("flags numbers not in the source", () => {
    expect(unsupportedNumbers("처리량 3배 향상, 응답 시간 30% 단축", [source])).toEqual(["3배"]);
  });
  it("does not match a number inside a longer number", () => {
    expect(unsupportedNumbers("200명 사용", [source])).toEqual(["200명"]);
  });
  it("does not let a digit match across different units", () => {
    expect(unsupportedNumbers("30배 빨라짐", [source])).toEqual(["30배"]);
  });
});
