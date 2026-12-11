import { z } from "zod";
import type { Candidate } from "@/db/cover-letters";
import { UNVERIFIED } from "@/lib/cover-letter";

export const RECOMMEND_VERSION = "cover-recommend-v1";
export const GENERATE_VERSION = "cover-generate-v1";

export const recommendSchema = z.object({
  picks: z
    .array(z.object({ id: z.string().describe("후보 id 그대로"), reason: z.string().describe("이 문항에 맞는 이유 한 문장") }))
    .describe("문항에 가장 잘 맞는 후보 2~3개"),
});

const list = (cs: Candidate[]) => cs.map((c) => `[${c.id}]\n${c.text}`).join("\n");
const postingBlock = (posting: string | null) => (posting ? `\n[채용 공고]\n${posting}\n` : "");

export function recommendPrompt(question: string, posting: string | null, candidates: Candidate[]) {
  return `자기소개서 문항에 쓸 경험을 고릅니다.

[문항]
${question}
${postingBlock(posting)}
[후보]
${list(candidates)}

규칙:
- 문항에 답하기에 가장 알맞은 후보 2~3개를 고릅니다. 후보가 그보다 적으면 있는 만큼 고릅니다.
- id는 대괄호 안의 값을 그대로 씁니다.
- 같은 경험의 경험(E:)과 스토리(S:)를 함께 고르지 말고 문항에 더 맞는 하나만 고릅니다.
- reason에는 후보 내용에 근거한 이유만 씁니다.`;
}

export function generatePrompt(question: string, charLimit: number, posting: string | null, selected: Candidate[]) {
  return `선택한 경험 자료만으로 자기소개서 문항의 답을 씁니다.

[문항]
${question}

[글자수]
공백 포함 ${charLimit}자 이내
${postingBlock(posting)}
[경험 자료]
${list(selected)}

규칙:
- 경험 자료에 있는 사실만 씁니다. 자료에 없는 기술, 수치, 성과, 역할, 기간을 만들지 않습니다.
- "${UNVERIFIED}"로 표시된 부분은 확인되지 않은 수치입니다. 그 자리에 숫자를 쓰지 말고 수치 없이 서술합니다.
- 채용 공고는 어휘와 표현만 참고합니다. 공고의 요구 역량을 경험 자료에 없는데 있는 것처럼 쓰지 않습니다.
- 근거가 모자라면 글자수를 채우려고 늘리거나 지어내지 말고 짧게 끝냅니다.
- 글자수를 넘기지 않습니다.
- 제목이나 설명 없이 답변 본문만 씁니다.`;
}
