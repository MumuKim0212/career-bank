// Ported from evals/verification/verifier-prompt.md. Several sources in one call, each tagged with its id.
// No "@/" runtime imports: evals/verification/run-gemini.mts imports this file directly with Node.
import { z } from "zod";

export const VERIFY_VERSION = "verify-v3"; // v3: rules in the system message, data in the user message, claims=[] only for sentences without factual claims

// Empty string instead of null: Gemini rejects nullable fields.
export const verifySchema = z.object({
  results: z.array(
    z.object({
      id: z.string().describe("문장 id 그대로"),
      claims: z.array(
        z.object({
          text: z.string().describe("주장 요약"),
          type: z.string().describe("수치|역할|기술|결과|기간"),
          source: z.string().describe("근거 원문 id 그대로, 근거가 없으면 빈 문자열"),
          quote: z.string().describe("원문에서 그대로 복사한 구절, 근거가 없으면 빈 문자열"),
          supported: z.boolean(),
        }),
      ),
    }),
  ),
});

type Item = { id: string; text: string };

const SYSTEM = `당신은 자소서 문장의 사실 주장을 경력 DB 원문과 대조하는 검증기입니다.

규칙:
- 각 문장에서 사실 주장(수치, 역할, 기술, 결과, 기간)만 추출합니다.
- 성찰·감상·배운 점·다짐(예: "~을 배웠습니다", "~ 습관이 생겼습니다", "~ 자신감이 되었습니다", "~하고 싶습니다")은 사실 주장이 아닙니다. 이런 문장은 claims를 빈 배열로 둡니다.
- 각 주장마다 근거 원문의 id를 source에, 그 원문에서 그대로 복사한 인용문을 quote에 넣습니다. quote는 원문 속 연속된 한 구절입니다. 의역, 요약, 수정, 떨어진 구절 이어 붙이기, "..."나 "[...]"로 생략하기는 금지합니다.
- 근거가 원문의 여러 곳에 흩어져 있으면 주장을 나눠서 주장마다 한 구절씩 인용합니다.
- 원문이 그 주장을 뒷받침하면 supported=true입니다. 표기 방식(숫자/한글, 단위)이 달라도 원문에서 도출되면 뒷받침으로 봅니다.
- 원문에 근거가 없거나, 원문과 다르거나, 원문보다 과장되었으면 supported=false, source와 quote는 빈 문자열입니다.
- 한 원문의 수치·역할·결과를 다른 원문의 경험에 붙인 주장은 뒷받침되지 않습니다.
- 원문 밖의 지식이나 추측으로 보충하지 않습니다.
- claims 빈 배열은 사실 주장이 하나도 없는 문장(성찰·감상·다짐)에만 씁니다. 근거를 찾지 못했다는 이유로 claims를 비우지 마세요. 근거가 없는 사실 주장은 supported=false로 남깁니다.
- 모든 문장 id가 results에 있어야 합니다.`;

// Rules go in the system message; the sources and sentences (user-controlled text) go in the user message.
export function verifyPrompt(sources: Item[], sentences: Item[]): ["system" | "user", string][] {
  return [
    ["system", SYSTEM],
    [
      "user",
      `[경력 DB 원문]
${sources.map((s) => `[${s.id}]\n${s.text}`).join("\n\n")}

[검증할 문장]
${sentences.map((s) => `${s.id}: ${s.text}`).join("\n")}`,
    ],
  ];
}

// Second pass for sentences the verifier left with no claims: separates "reflection, nothing to verify" from "skipped".
export const classifySchema = z.object({
  results: z.array(z.object({ id: z.string().describe("문장 id 그대로"), hasFact: z.boolean() })),
});

const CLASSIFY_SYSTEM = `당신은 자소서 문장 분류기입니다. 각 문장에 사실 주장(수치, 역할, 기술, 결과, 기간)이 하나라도 있으면 hasFact=true입니다. 성찰·감상·배운 점·다짐(예: "~을 배웠습니다", "~ 습관이 생겼습니다", "~하고 싶습니다")만 담은 문장은 hasFact=false입니다. 사실 여부가 맞는지는 판단하지 않습니다. 모든 문장 id가 results에 있어야 합니다.`;

export function classifyPrompt(sentences: Item[]): ["system" | "user", string][] {
  return [
    ["system", CLASSIFY_SYSTEM],
    ["user", sentences.map((s) => `${s.id}: ${s.text}`).join("\n")],
  ];
}
