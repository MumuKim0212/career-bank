import { describe, expect, it } from "vitest";
import { normalizeTag, normalizeTags } from "./tech-dictionary";

describe("normalizeTag", () => {
  it("maps aliases to canonical tech names", () => {
    expect(normalizeTag("nodejs")).toEqual({ name: "Node.js", kind: "tech" });
    expect(normalizeTag(" spring boot ")).toEqual({ name: "Spring Boot", kind: "tech" });
    expect(normalizeTag("K8S")).toEqual({ name: "Kubernetes", kind: "tech" });
    expect(normalizeTag("스프링")).toEqual({ name: "Spring", kind: "tech" });
  });

  it("keeps unknown words as free tags", () => {
    expect(normalizeTag("성능  개선")).toEqual({ name: "성능 개선", kind: "free" });
    expect(normalizeTag("   ")).toBeNull();
  });
});

describe("normalizeTags", () => {
  it("dedupes after normalization", () => {
    expect(normalizeTags(["React", "reactjs", "리액트", "장애 대응"])).toEqual([
      { name: "React", kind: "tech" },
      { name: "장애 대응", kind: "free" },
    ]);
  });
});
