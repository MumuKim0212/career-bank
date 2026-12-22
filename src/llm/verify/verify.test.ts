import { beforeEach, describe, expect, it, vi } from "vitest";
import { verifyText } from "./verify";

const calls = vi.hoisted(() => ({ verify: vi.fn(), classify: vi.fn() }));
vi.mock("@/llm/model", async () => {
  const { verifySchema } = await import("./prompt");
  return {
    getModel: () => ({
      withStructuredOutput: (schema: unknown) => ({ invoke: (...a: unknown[]) => (schema === verifySchema ? calls.verify(...a) : calls.classify(...a)) }),
    }),
  };
});

const sources = [{ id: "S1", text: "주문 API 응답 시간을 3.5배 줄였다. 캐시 설정은 팀원이 맡았다." }];
const text = "주문 API 응답 시간을 3.5배 줄였습니다. 팀 리더로서 전체를 이끌었습니다. 협업의 중요성을 배웠습니다.";
const grounded = { text: "3.5배", type: "수치", source: "S1", quote: "주문 API 응답 시간을 3.5배 줄였다.", supported: true };

beforeEach(() => {
  calls.verify.mockReset();
  calls.classify.mockReset();
});

describe("verifyText empty-claims guard", () => {
  it("flags an empty-claims sentence that states facts and keeps a reflection sentence", async () => {
    calls.verify.mockResolvedValue({ results: [{ id: "s1", claims: [grounded] }, { id: "s2", claims: [] }, { id: "s3", claims: [] }] });
    calls.classify.mockResolvedValue({ results: [{ id: "s2", hasFact: true }, { id: "s3", hasFact: false }] });
    const out = await verifyText(text, sources);
    expect(out.map((v) => v.grounded)).toEqual([true, false, true]);
    expect(calls.classify).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(calls.classify.mock.calls[0])).not.toContain("S1"); // only the empty sentences, no sources
  });

  it("treats an id missing from the classifier answer as unverified", async () => {
    calls.verify.mockResolvedValue({ results: [{ id: "s1", claims: [grounded] }, { id: "s2", claims: [] }, { id: "s3", claims: [] }] });
    calls.classify.mockResolvedValue({ results: [{ id: "s3", hasFact: false }] });
    expect((await verifyText(text, sources)).map((v) => v.grounded)).toEqual([true, false, true]);
  });

  it("throws when the classifier call fails, so the caller retries", async () => {
    calls.verify.mockResolvedValue({ results: [{ id: "s1", claims: [grounded] }, { id: "s2", claims: [] }, { id: "s3", claims: [] }] });
    calls.classify.mockRejectedValue(new Error("boom"));
    await expect(verifyText(text, sources)).rejects.toThrow("boom");
  });

  it("skips the second call when no sentence is empty, and still flags a skipped sentence", async () => {
    calls.verify.mockResolvedValue({ results: [{ id: "s1", claims: [grounded] }, { id: "s2", claims: [{ ...grounded, supported: false, source: "", quote: "" }] }] });
    const out = await verifyText(text, sources);
    expect(out.map((v) => v.grounded)).toEqual([true, false, false]); // s3 skipped by the model
    expect(calls.classify).not.toHaveBeenCalled();
  });
});
