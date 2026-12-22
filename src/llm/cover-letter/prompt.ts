import { z } from "zod";
import type { Candidate } from "@/db/cover-letters";
import { UNVERIFIED } from "@/lib/cover-letter";
import { GENERATE_GUIDE, RECOMMEND_GUIDE } from "./guide";

export const ANALYZE_VERSION = "posting-analyze-v2";
export const RECOMMEND_VERSION = "cover-recommend-v5";
export const FOLLOW_UP_VERSION = "cover-followup-v2";
export const GENERATE_VERSION = "cover-generate-v4"; // recommend-v5, generate-v4: writing guide per question type (guide.ts) added to the system message

type Messages = ["system" | "user", string][];

export const analyzeSchema = z.object({
  requirements: z
    .array(z.string().describe("요구사항 하나. 공고 표현을 살려 짧게"))
    .describe("자격요건, 우대사항, 주요 업무에서 뽑은 요구사항 3~8개. 중요한 것부터"),
});

export const recommendSchema = z.object({
  picks: z
    .array(
      z.object({
        id: z.string().describe("후보 id 그대로"),
        reason: z.string().describe("이 문항에 맞는 이유 한 문장"),
        requirements: z
          .array(z.string())
          .describe("이 후보 내용이 실제로 뒷받침하는 공고 요구사항. 목록의 문장 그대로. 없으면 빈 배열"),
      }),
    )
    .describe("문항에 가장 잘 맞는 후보 2~3개"),
});

const list = (cs: Candidate[]) => cs.map((c) => `[${c.id}]\n${c.text}`).join("\n");
const postingBlock = (posting: string | null) => (posting ? `\n[채용 공고]\n${posting}\n` : "");

export function analyzePrompt(posting: string): Messages {
  return [
    [
      "system",
      `채용 공고에서 지원자에게 요구하는 역량과 경험을 뽑습니다.

규칙:
- 공고에 적힌 내용만 뽑습니다. 회사 소개, 복지, 전형 절차는 빼습니다.
- 비슷한 항목은 하나로 합칩니다.`,
    ],
    ["user", `[채용 공고]\n${posting}`],
  ];
}

const requirementsBlock = (rs: string[]) => (rs.length ? `\n[공고 요구사항]\n${rs.map((r) => `- ${r}`).join("\n")}\n` : "");

export function recommendPrompt(question: string, requirements: string[], candidates: Candidate[]): Messages {
  return [
    [
      "system",
      `자기소개서 문항에 쓸 경험을 고릅니다.

규칙:
- 문항에 답하기에 가장 알맞은 후보 2~3개를 고릅니다. 후보가 그보다 적으면 있는 만큼 고릅니다.
- id는 대괄호 안의 값을 그대로 씁니다.
- 같은 경험의 경험(E:)과 스토리(S:)를 함께 고르지 말고 문항에 더 맞는 하나만 고릅니다.
- reason에는 후보 내용에 근거한 이유만 씁니다.
- 후보의 "맞는 문항"은 사용자가 직접 적은 적합 문항 유형입니다. 문항과 맞으면 그 후보를 우선합니다.
- 공고 요구사항이 있으면, 문항에 맞는 후보 가운데 요구사항을 더 많이 뒷받침하는 후보를 먼저 고릅니다.
- requirements에는 후보 내용으로 실제 뒷받침되는 요구사항만 넣습니다. 비슷해 보이기만 하는 것은 넣지 않습니다.

${RECOMMEND_GUIDE}`,
    ],
    [
      "user",
      `[문항]
${question}
${requirementsBlock(requirements)}
[후보]
${list(candidates)}`,
    ],
  ];
}

export const followUpSchema = z.object({
  questions: z.array(z.string().describe("질문 하나. 한 가지만 묻는 짧은 문장")).describe("빠진 사실을 묻는 질문 0~3개"),
});

export function followUpPrompt(question: string, selected: Candidate[]): Messages {
  return [
    [
      "system",
      `선택한 경험 자료로 자기소개서 문항에 답하기 전에, 답에 꼭 필요한데 자료에 빠진 사실을 사용자에게 묻습니다.

규칙:
- 문항에 답하는 데 필요한데 자료에 없는 사실만 묻습니다. 자료에 이미 있는 내용은 묻지 않습니다.
- 질문은 최대 3개입니다. 자료로 충분하면 빈 배열을 돌려줍니다.
- 한 질문에 한 가지만 묻습니다. 예: 그 방법을 고른 이유, 본인이 맡은 부분, 겪은 어려움.
- 수치를 지어내도록 유도하지 않습니다. 모르면 비워도 되는 질문으로 씁니다.`,
    ],
    [
      "user",
      `[문항]
${question}

[경험 자료]
${list(selected)}`,
    ],
  ];
}

export function generatePrompt(question: string, charLimit: number, posting: string | null, selected: Candidate[]): Messages {
  return [
    [
      "system",
      `선택한 경험 자료만으로 자기소개서 문항의 답을 씁니다.

규칙:
- 경험 자료에 있는 사실만 씁니다. 자료에 없는 기술, 수치, 성과, 역할, 기간을 만들지 않습니다.
- [A:]로 시작하는 자료는 사용자가 직접 답한 추가 사실입니다. 경험 자료와 같이 근거로 씁니다.
- "${UNVERIFIED}"로 표시된 부분은 확인되지 않은 수치입니다. 그 자리에 숫자를 쓰지 말고 수치 없이 서술합니다.
- 채용 공고는 어휘와 표현만 참고합니다. 공고의 요구 역량을 경험 자료에 없는데 있는 것처럼 쓰지 않습니다.
- 근거가 모자라면 글자수를 채우려고 늘리거나 지어내지 말고 짧게 끝냅니다.
- 글자수를 넘기지 않습니다.
- 제목이나 설명 없이 답변 본문만 씁니다.

${GENERATE_GUIDE}`,
    ],
    [
      "user",
      `[문항]
${question}

[글자수]
공백 포함 ${charLimit}자 이내
${postingBlock(posting)}
[경험 자료]
${list(selected)}`,
    ],
  ];
}
