"""Prompts and output schemas. Rules go in the system message; user-controlled text goes in the user message.

Bump the version constant whenever a prompt changes: it is stored with the results.
Schemas use an empty string or list instead of null: Gemini rejects nullable fields.
"""

from typing import Annotated

from pydantic import BaseModel, Field

from app.lib.cover_letter import UNVERIFIED
from app.llm.guide import GENERATE_GUIDE, RECOMMEND_GUIDE

INGEST_VERSION = "ingest-v6"
ANALYZE_VERSION = "posting-analyze-v2"
RECOMMEND_VERSION = "cover-recommend-v6"
FOLLOW_UP_VERSION = "cover-followup-v2"
GENERATE_VERSION = "cover-generate-v6"
VERIFY_VERSION = "verify-v3"

Messages = list[tuple[str, str]]
Item = dict[str, str]  # {"id", "text"}; candidates also carry "facts"


# --- ingest


class DecomposedExperience(BaseModel):
    title: str = Field(description="경험을 한 줄로 부르는 이름")
    organization: str = Field(description="회사·학교·단체 이름, 없으면 빈 문자열")
    project: str = Field(description="이 경험이 속한 상위 프로젝트·서비스 이름, 없으면 빈 문자열")
    startMonth: str = Field(description="YYYY-MM, 없으면 빈 문자열")
    endMonth: str = Field(description="YYYY-MM, 진행 중이거나 모르면 빈 문자열")
    role: str = Field(description="본인의 직무·담당, 없으면 빈 문자열")
    situation: str = Field(description="문제·배경(왜 이 일을 했는지), 없으면 빈 문자열")
    actions: str = Field(description="본인이 직접 한 일, 없으면 빈 문자열")
    results: str = Field(description="결과·성과, 없으면 빈 문자열")
    keywords: list[str] = Field(description="이 경험의 기술 스택과 핵심 업무 키워드, 없으면 빈 배열")


class Decomposed(BaseModel):
    experiences: list[DecomposedExperience]


_DECOMPOSE = """당신은 이력서나 경력 설명에서 경험을 추출하는 도구입니다.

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
- 학력, 자격증, 연락처, 자기소개처럼 경험이 아닌 정보는 제외합니다."""


def decompose_prompt(source: str) -> Messages:
    return [("system", _DECOMPOSE), ("user", f"[원문]\n{source}")]


# --- cover letter


class Analyzed(BaseModel):
    requirements: list[Annotated[str, Field(description="요구사항 하나. 공고 표현을 살려 짧게")]] = Field(
        description="자격요건, 우대사항, 주요 업무에서 뽑은 요구사항 3~8개. 중요한 것부터"
    )


class RecommendedPick(BaseModel):
    id: str = Field(description="후보 id 그대로")
    reason: str = Field(description="이 문항에 맞는 이유 한 문장")
    requirements: list[str] = Field(
        description="이 후보 내용이 실제로 뒷받침하는 공고 요구사항. 목록의 문장 그대로. 없으면 빈 배열"
    )
    keywords: list[str] = Field(
        description="이 후보의 키워드 줄에 있는 것 중 위 requirements를 직접 뒷받침하는 것. 표기 그대로. 없으면 빈 배열"
    )


class Recommended(BaseModel):
    picks: list[RecommendedPick] = Field(description="문항에 가장 잘 맞는 후보 2~3개")


class FollowUps(BaseModel):
    questions: list[Annotated[str, Field(description="질문 하나. 한 가지만 묻는 짧은 문장")]] = Field(
        description="빠진 사실을 묻는 질문 0~3개"
    )


def _list(items: list[Item]) -> str:
    return "\n".join(f"[{c['id']}]\n{c['text']}" for c in items)


_ANALYZE = """채용 공고에서 지원자에게 요구하는 역량과 경험을 뽑습니다.

규칙:
- 공고에 적힌 내용만 뽑습니다. 회사 소개, 복지, 전형 절차는 빼습니다.
- 비슷한 항목은 하나로 합칩니다."""


def analyze_prompt(posting: str) -> Messages:
    return [("system", _ANALYZE), ("user", f"[채용 공고]\n{posting}")]


_RECOMMEND = f"""자기소개서 문항에 쓸 경험을 고릅니다.

규칙:
- 문항에 답하기에 가장 알맞은 후보 2~3개를 고릅니다. 후보가 그보다 적으면 있는 만큼 고릅니다.
- id는 대괄호 안의 값을 그대로 씁니다.
- 같은 경험의 경험(E:)과 스토리(S:)를 함께 고르지 말고 문항에 더 맞는 하나만 고릅니다.
- reason에는 후보 내용에 근거한 이유만 씁니다.
- 후보의 "맞는 문항"은 사용자가 직접 적은 적합 문항 유형입니다. 문항과 맞으면 그 후보를 우선합니다.
- 공고 요구사항이 있으면, 문항에 맞는 후보 가운데 요구사항을 더 많이 뒷받침하는 후보를 먼저 고릅니다.
- requirements에는 후보 내용으로 실제 뒷받침되는 요구사항만 넣습니다. 비슷해 보이기만 하는 것은 넣지 않습니다.
- keywords에는 그 후보의 "키워드" 줄에 있는 것만 고릅니다. 같은 계열이어도 그 요구사항에 쓰이지 않은 기술은 넣지 않습니다(예: 요구사항이 Kafka인데 RabbitMQ). 키워드 줄이 없는 후보는 빈 배열입니다.

{RECOMMEND_GUIDE}"""


def recommend_prompt(question: str, requirements: list[str], candidates: list[Item]) -> Messages:
    reqs = "\n[공고 요구사항]\n" + "\n".join(f"- {r}" for r in requirements) + "\n" if requirements else ""
    return [("system", _RECOMMEND), ("user", f"[문항]\n{question}\n{reqs}\n[후보]\n{_list(candidates)}")]


_FOLLOW_UP = """선택한 경험 자료로 자기소개서 문항에 답하기 전에, 답에 꼭 필요한데 자료에 빠진 사실을 사용자에게 묻습니다.

규칙:
- 문항에 답하는 데 필요한데 자료에 없는 사실만 묻습니다. 자료에 이미 있는 내용은 묻지 않습니다.
- 질문은 최대 3개입니다. 자료로 충분하면 빈 배열을 돌려줍니다.
- 한 질문에 한 가지만 묻습니다. 예: 그 방법을 고른 이유, 본인이 맡은 부분, 겪은 어려움.
- 수치를 지어내도록 유도하지 않습니다. 모르면 비워도 되는 질문으로 씁니다."""


def follow_up_prompt(question: str, selected: list[Item]) -> Messages:
    return [("system", _FOLLOW_UP), ("user", f"[문항]\n{question}\n\n[경험 자료]\n{_list(selected)}")]


_GENERATE = f"""선택한 경험 자료만으로 자기소개서 문항의 답을 씁니다.

규칙:
- 경험 자료에 있는 사실만 씁니다. 자료에 없는 기술, 수치, 성과, 역할, 기간을 만들지 않습니다.
- [A:]로 시작하는 자료는 사용자가 직접 답한 추가 사실입니다. 경험 자료와 같이 근거로 씁니다.
- "{UNVERIFIED}"로 표시된 부분은 확인되지 않은 수치입니다. 그 자리에 숫자를 쓰지 말고 수치 없이 서술합니다.
- 채용 공고는 어휘와 표현만 참고합니다. 공고의 요구 역량을 경험 자료에 없는데 있는 것처럼 쓰지 않습니다.
- 근거가 모자라면 글자수를 채우려고 늘리거나 지어내지 말고 짧게 끝냅니다.
- 글자수를 넘기지 않습니다.
- 제목이나 설명 없이 답변 본문만 씁니다.

{GENERATE_GUIDE}"""


# Models cannot count bytes, so a byte limit becomes characters. Hangul is 2 bytes, so half the bytes always fits.
def _limit(n: int, unit: str) -> str:
    if unit == "bytes":
        return f"공백 포함 {n // 2}자 이내"
    return f"공백 {'제외' if unit == 'without_spaces' else '포함'} {n}자 이내"


def generate_prompt(question: str, char_limit: int, unit: str, posting: str | None, selected: list[Item]) -> Messages:
    post = f"\n[채용 공고]\n{posting}\n" if posting else ""
    limit = _limit(char_limit, unit)
    return [
        ("system", _GENERATE),
        ("user", f"[문항]\n{question}\n\n[글자수]\n{limit}\n{post}\n[경험 자료]\n{_list(selected)}"),
    ]


# --- verify


class ClaimOut(BaseModel):
    text: str = Field(description="주장 요약")
    type: str = Field(description="수치|역할|기술|결과|기간")
    source: str = Field(description="근거 원문 id 그대로, 근거가 없으면 빈 문자열")
    quote: str = Field(description="원문에서 그대로 복사한 구절, 근거가 없으면 빈 문자열")
    supported: bool


class SentenceClaims(BaseModel):
    id: str = Field(description="문장 id 그대로")
    claims: list[ClaimOut]


class Verified(BaseModel):
    results: list[SentenceClaims]


_VERIFY = """당신은 자소서 문장의 사실 주장을 경력 DB 원문과 대조하는 검증기입니다.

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
- 모든 문장 id가 results에 있어야 합니다."""


def verify_prompt(sources: list[Item], sentences: list[Item]) -> Messages:
    src = "\n\n".join(f"[{s['id']}]\n{s['text']}" for s in sources)
    return [("system", _VERIFY), ("user", f"[경력 DB 원문]\n{src}\n\n[검증할 문장]\n{_lines(sentences)}")]


def _lines(sentences: list[Item]) -> str:
    return "\n".join(f"{s['id']}: {s['text']}" for s in sentences)


# Second pass for sentences the verifier left with no claims: separates "reflection, nothing to verify" from "skipped".
class SentenceFact(BaseModel):
    id: str = Field(description="문장 id 그대로")
    hasFact: bool


class Classified(BaseModel):
    results: list[SentenceFact]


_CLASSIFY = """당신은 자소서 문장 분류기입니다. 각 문장에 사실 주장(수치, 역할, 기술, 결과, 기간)이 하나라도 있으면 hasFact=true입니다. 성찰·감상·배운 점·다짐(예: "~을 배웠습니다", "~ 습관이 생겼습니다", "~하고 싶습니다")만 담은 문장은 hasFact=false입니다. 사실 여부가 맞는지는 판단하지 않습니다. 모든 문장 id가 results에 있어야 합니다."""


def classify_prompt(sentences: list[Item]) -> Messages:
    return [("system", _CLASSIFY), ("user", _lines(sentences))]
