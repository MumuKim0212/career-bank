import { z } from "zod";

export const PROMPT_VERSION = "ingest-v6"; // v6: same text as v5, rules in the system message and the source in the user message

// Empty string means "not in the source"; cleanDraft turns it into null. (Gemini rejects nullable fields.)
export const decomposeSchema = z.object({
  experiences: z.array(
    z.object({
      title: z.string().describe("경험을 한 줄로 부르는 이름"),
      organization: z.string().describe("회사·학교·단체 이름, 없으면 빈 문자열"),
      project: z.string().describe("이 경험이 속한 상위 프로젝트·서비스 이름, 없으면 빈 문자열"),
      startMonth: z.string().describe("YYYY-MM, 없으면 빈 문자열"),
      endMonth: z.string().describe("YYYY-MM, 진행 중이거나 모르면 빈 문자열"),
      role: z.string().describe("본인의 직무·담당, 없으면 빈 문자열"),
      situation: z.string().describe("문제·배경(왜 이 일을 했는지), 없으면 빈 문자열"),
      actions: z.string().describe("본인이 직접 한 일, 없으면 빈 문자열"),
      results: z.string().describe("결과·성과, 없으면 빈 문자열"),
      keywords: z.array(z.string()).describe("이 경험의 기술 스택과 핵심 업무 키워드, 없으면 빈 배열"),
    }),
  ),
});

// Rules go in the system message; the pasted source (user-controlled text) goes in the user message.
export function decomposePrompt(source: string): ["system" | "user", string][] {
  return [["system", DECOMPOSE_SYSTEM], ["user", `[원문]\n${source}`]];
}

const DECOMPOSE_SYSTEM = `당신은 이력서나 경력 설명에서 경험을 추출하는 도구입니다.

규칙:
- 경험 1건은 하나의 문제를 해결하거나 하나의 기능을 만든 단위입니다. 한 회사나 프로젝트 아래 번호·소제목으로 나뉜 항목이 있으면 항목마다 경험 1건으로 나눕니다.
- 나눈 경험의 title은 그 항목의 소제목으로 하고, organization·project·기간·role은 상위 회사·프로젝트의 값을 씁니다.
- project는 상위 프로젝트·서비스의 이름을 원문 표기 그대로 씁니다(예: 채팅 서버 프로젝트). 설명문이 이름 역할을 하면 그 문장을 그대로 씁니다. 하위 항목이 없으면 빈 문자열입니다. 상위 회사 항목의 직함·직급(예: 소프트웨어 엔지니어 / 사원)은 본인의 role입니다.
- 원문에 있는 내용만 옮깁니다. 원문에 없으면 추측하지 말고 빈 문자열로 둡니다.
- 수치, 기술명, 고유명사는 원문 표기 그대로 씁니다. 수치를 바꾸거나 새로 만들지 않습니다.
- situation은 그 일을 하게 된 문제·배경, actions는 본인이 한 일, results는 결과입니다. 원문 문장을 가능한 그대로 쓰고, 과장하거나 다듬지 않습니다.
- role에는 본인의 직무나 담당만 씁니다. 팀 구성(예: 백엔드 2명 / 프론트엔드 1명), 프로젝트 종류(예: 개인 프로젝트, 팀 프로젝트)는 role이 아닙니다. 본인의 역할이 원문에 없으면 빈 문자열입니다.
- organization은 그 경험이 속한 회사·단체가 원문에 함께 적혀 있을 때만 씁니다. 학력 등 다른 항목에서 가져오지 않습니다.
- keywords에는 이 경험에 원문으로 나온 기술명(언어·프레임워크·DB·인프라 등)과 핵심 업무 키워드(예: 성능 개선, 장애 대응)를 원문 표기대로 넣습니다. 원문에 없는 기술은 넣지 않습니다.
- 기간은 YYYY-MM 형식입니다. 월을 알 수 없으면 빈 문자열입니다.
- 학력, 자격증, 연락처, 자기소개처럼 경험이 아닌 정보는 제외합니다.`;
