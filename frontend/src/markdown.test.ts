import { expect, it } from "vitest";
import { type Draft, parseMarkdown, problems, toMarkdown } from "./markdown";

const EMPTY: Draft = { title: "", organization: "", project: "", startMonth: "", endMonth: "", role: "", situation: "", actions: "", results: "" };

it("reads back every field of an exported file", () => {
  const items: Draft[] = [
    {
      title: "# 주문 API ## 개선",
      organization: "가상회사",
      project: "주문",
      startMonth: "2024-03",
      endMonth: "2024-06",
      role: "백엔드",
      situation: "첫 줄\n\n## 원인\n### 결과\n##\n#### 넷\n##붙임\n\\## 백슬래시\n\\\\### 둘",
      actions: "- 인덱스 추가\n  - 들여쓰기\n\n```sql\nselect 1\n```",
      results: "820ms → 310ms",
    },
    { ...EMPTY, title: "제목만" },
  ];
  expect(parseMarkdown(toMarkdown(items))).toEqual({ items, skipped: "" });
  expect(parseMarkdown(`\uFEFF${toMarkdown(items).replaceAll("\n", "\r\n")}`)).toEqual({ items, skipped: "" });
});

it("keeps text that has no field name", () => {
  const { items, skipped } = parseMarkdown("# 내 경력\n\n## 스터디 앱\n혼자 만들었다.\n### 결과\n31건\n### 배운 점\n테스트\n### 결과\n12명");
  expect(items).toEqual([{ ...EMPTY, title: "스터디 앱", situation: "혼자 만들었다.\n### 배운 점\n테스트", results: "31건\n12명" }]);
  expect(skipped).toBe("# 내 경력");
  expect(parseMarkdown("제목 없는 글").items).toEqual([]);
});

it("reports what the server would refuse", () => {
  expect(problems([{ ...EMPTY, title: "가", startMonth: "2024-03" }])).toEqual([]);
  expect(problems([{ ...EMPTY, endMonth: "2024.3" }, { ...EMPTY, title: "나", actions: "a".repeat(10_001) }])).toHaveLength(3);
});
