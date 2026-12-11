import { describe, expect, it } from "vitest";
import { aiFields, applyAnswers, buildQuestions, claimsFor, cleanDraft } from "./ingest";

const draft = cleanDraft({ title: "주문 API 개선", startMonth: "2024.03", role: " ", actions: "캐시 도입으로 응답 40% 단축", results: null });

describe("cleanDraft", () => {
  it("nulls blanks and invalid months, keeps a title", () => {
    expect(draft.startMonth).toBeNull();
    expect(draft.role).toBeNull();
    expect(cleanDraft({ title: "" }).title).toBe("제목 없음");
  });
});

describe("questions and answers", () => {
  const questions = buildQuestions([draft]);
  it("asks once for each missing key field", () => {
    expect(questions.map((q) => q.field)).toEqual(["startMonth", "role", "situation", "results"]);
  });
  it("fills answered blanks, skips empty and invalid months, appends Q/A", () => {
    const { drafts, appendix } = applyAnswers([draft], questions, { "0:startMonth": "작년 봄", "0:role": "백엔드 개발", "0:results": "" });
    expect(drafts[0]).toMatchObject({ startMonth: null, role: "백엔드 개발", results: null });
    expect(appendix).toContain("A: 백엔드 개발");
    expect(appendix).not.toContain("작년 봄");
  });
  it("returns no appendix without answers", () => {
    expect(applyAnswers([draft], questions, {}).appendix).toBe("");
  });
});

describe("aiFields and claimsFor", () => {
  it("marks only fields the model filled", () => {
    expect(aiFields(draft)).toEqual(["title", "actions"]);
  });
  it("flags numbers missing from the source", () => {
    expect(claimsFor(draft, "주문 API에 캐시를 도입했다")).toEqual([{ field: "actions", claim: "40%" }]);
    expect(claimsFor(draft, "캐시로 응답을 40 % 줄였다")).toEqual([]);
  });
});
