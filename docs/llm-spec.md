# LLM 흐름 명세

그래프 순서·상태·중단 지점, 프롬프트 목록, LLM 흐름의 API를 정한다.
CRUD API와 DB 스키마는 이미 코드가 있어 여기에 다시 적지 않는다. CRUD는 백엔드의 `/docs`(OpenAPI), 스키마는 `backend/app/models.py`와 Alembic 기준선이 기준이다.

프롬프트 문구도 복사하지 않는다. 기준은 아래 표의 파일이다.

## 공통 규칙

- 모델은 한 곳에서 만든다(`/admin/settings`에서 고른 모델, 고르지 않았으면 `LLM_MODEL`. temperature 0. 단 `gemini-3.5-flash-lite`는 이 값을 무시하므로 같은 입력도 결과가 달라질 수 있다). 버전 상수와 모델 이름을 결과와 함께 저장한다. 모델 이름은 호출한 시점의 것을 그래프 상태(`model`)에 넣어 두고 쓴다. 답을 기다리는 동안 설정이 바뀔 수 있기 때문이다.
- 구조화 출력 스키마는 null을 쓰지 않는다(Gemini가 거부한다). 값이 없으면 빈 문자열이나 빈 배열이다.
- 규칙은 system 메시지, 사용자가 준 텍스트(이력서, 공고, 문항, 경험 자료, 답변)는 user 메시지에 넣는다.
- 전화번호와 이메일은 모델에 보내기 직전에 `(전화번호)`, `(이메일)`로 바꾼다(`backend/app/llm/model.py` 한 곳). DB와 체크포인트에는 원문이 남는다. 인용 대조도 바꾼 텍스트로 한다.
- 체크포인트는 Postgres에 둔다. Next.js는 `langgraph`, Python은 `langgraph_py` 스키마를 쓴다(형식이 서로 호환되지 않는다). 전체 삭제는 두 스키마를 모두 지운다. 스레드 id는 `{userId}:ingest:{sourceId}`, `{userId}:cover:{coverId}`이고, 전체 삭제가 `{userId}:` 접두어로 지우므로 형식을 바꾸지 않는다.
- LLM 호출과 interrupt는 다른 노드에 둔다. 재개하면 그 노드가 처음부터 다시 실행되기 때문이다.
- 재시도: 최대 3회, 1초·2초 간격. 429가 아닌 4xx는 재시도하지 않는다. 두 번째 시도부터는 마지막 체크포인트에서 이어 간다.
- 실패하면 행의 `lastError`에 남긴다. 모델 제공자의 오류(상태 코드가 있는 것)만 메시지를 500자까지 저장하고, 나머지는 사용자 텍스트가 섞일 수 있어 오류 종류만 저장한다. 관리자는 `/admin/errors`에서 본다. 화면은 상태 조회 결과로 "다시 시도"를 보여 준다. 다음 성공이 `lastError`를 지운다. 실패할 때마다 `error_log`에도 한 행을 남기고, 이것은 90일 뒤에 지운다.
- 모델 호출은 시도마다 `ai_call`에 한 행을 남긴다(사용자, 노드, 모델, 토큰, 시간, 비용, 오류). 그래프 밖의 호출은 남기지 않는다. 사용자와 노드는 LangGraph가 넘기는 `run_manager.metadata`에서 읽는다. 저장에 실패해도 처리는 계속한다.
- 읽을 체크포인트가 없으면 "다시 시도"가 저장된 행(원문, 문항)으로 처음부터 시작한다. Next.js에서 진행 중이던 작업도 이렇게 이어 간다.
- 한 스레드는 한 번에 하나만 실행한다. 실행 중이면 상태는 `running`이고, 다시 요청하면 409다. 기다리는 단계와 다른 단계의 답을 보내도 409다.
- LLM을 부르는 모든 요청에는 로그인과 LLM 전송 동의가 필요하다. 상태 조회에는 로그인만 필요하다.
- 같은 요청들은 관리자가 AI를 멈췄거나 오늘(한국 시간) 성공한 호출이 하루 한도에 닿으면 429와 한국어 안내를 준다(`require_consent`). 이미 시작한 단계는 끝까지 처리한다.
- 한 사용자가 한 번에 실행하는 단계는 3개까지다(`runner.py`의 `MAX_RUNNING`). 넘으면 429와 한국어 안내를 주고 새 행을 저장하지 않는다.

## 그래프 1: ingest (원문 → 경험 초안)

`decompose → ask(중단) → save`

| 노드 | 하는 일 |
|---|---|
| decompose | LLM 1회. 결과를 `cleanDraft`로 정리하고 빈 칸 질문을 `buildQuestions`로 만든다(LLM 아님) |
| ask | 질문이 없으면 통과. 있으면 `{questions}`로 중단. 답은 `{질문 key: 답}`이고 빈 칸만 채우며, 답한 내용은 원문 끝 `[추가 답변]`에 붙인다 |
| save | 한 트랜잭션으로 원문 갱신, 경험, 필드 출처, 미확인 수치, 태그를 저장한다 |

상태: `userId, sourceId, source, model, aiDrafts, aiKeywords, drafts, questions, experienceIds`.
`aiDrafts`(모델 출력)와 `drafts`(답변 반영)를 따로 둔다. 출처와 수치 확인은 `aiDrafts` 기준이다. 사용자가 답한 칸은 AI 초안이 아니기 때문이다.

상태 조회 결과: 중단 중이면 `questions`, 끝났으면 `experienceIds`, 둘 다 없으면 실패다.

## 그래프 2: cover-letter (문항 → 답변)

`analyze → recommend → choose(중단) → ask → answer(중단) → generate → verify → save`

| 노드 | 하는 일 |
|---|---|
| analyze | 공고가 있고 후보가 있을 때만 LLM 1회. 요구사항 최대 8개 |
| recommend | 후보가 있을 때만 LLM 1회. 최대 3개. id는 `[]`·접두어 누락을 허용해 맞추고, 모르는 id와 목록에 없는 요구사항은 버린다. 문항·요구사항·이유와 가장 많이 겹치는 경험 문장을 코드로 골라 `evidence`에 넣는다(없으면 null) |
| choose | `{picks, requirements}`로 중단. 답은 후보 id 목록이다 |
| ask | 후보를 다시 읽는다. LLM 1회. 질문 최대 3개 |
| answer | 질문이 없으면 통과. 있으면 `{questions}`로 중단. 답은 순서대로 문자열 목록이고 빈 답은 건너뜀이다 |
| generate | LLM 1회(일반 텍스트) |
| verify | 아래 "검증" |
| save | `content, model, promptVersion, verification, selection{picked, selected, requirements}, followUp`을 저장한다 |

상태: `userId, coverId, question, charLimit, charLimitUnit, posting, requirements, candidates, picks, selected, questions, followUp, content, model, verification`.

- 후보(`loadCandidates`): 경험은 `E:{id}`, 스토리는 `S:{id}`. 미확인 수치는 `(미확인 수치)`로 가린다. 스토리에는 그 경험의 수치를 모두 적용한다. "내가 한 일"이 빈 스토리는 뺀다. 추천은 시작할 때 읽은 후보로 하고, 고른 뒤 `ask`에서 다시 읽어 그 사이에 추가하거나 고친 경험을 반영한다.
- 고를 수 있는 목록(`options`: `{id, label, drafts}`)은 상태에 넣지 않고 상태를 조회할 때 DB에서 만든다. `drafts`는 확인하지 않은 AI 초안 칸 수다. 답에서 지금 없는 id는 버리고, 남는 것이 없으면 409다.
- 바이트 기준은 한글 2바이트로 보고, 생성 프롬프트에는 `바이트 ÷ 2`를 공백 포함 글자수로 넣는다. 실제 바이트는 화면에서 센다.
- 생성과 검증이 쓰는 자료는 고른 후보와 답변(`A:answers`)뿐이다.
- 상태 조회 결과: `content`가 있으면 완료, 아니면 중단 값(`picks` 또는 `questions`), 둘 다 없으면 실패다.

## 검증 (`verifyText`)

1. 코드로 문장을 나누고 `s1, s2, …`를 붙인다.
2. LLM 1회로 문장마다 주장과 인용을 받는다.
3. 주장이 빈 문장이 있으면 그 문장만 LLM에 다시 보내 사실이 있는지 분류한다. 원문은 보내지 않는다.
4. 코드로 인용이 원문에 있는지 대조한다.

근거 있음이 되려면 모델이 그 문장을 빠뜨리지 않았고, 빈 주장이면 사실 없음으로 분류됐고, 모든 주장이 인용 대조를 통과해야 한다. 분류 답에서 빠진 문장은 근거 없음이다.

## 프롬프트 목록

| 용도 | 버전 | 문구(기준 파일) | 출력 |
|---|---|---|---|
| 경험 분해 | `ingest-v6` | `backend/app/llm/prompts.py` | 경험 배열 |
| 공고 분석 | `posting-analyze-v2` | `backend/app/llm/prompts.py` | 요구사항 배열 |
| 경험 추천 | `cover-recommend-v5` | 위 파일 + `guide.py` | id·이유·요구사항 |
| 추가 질문 | `cover-followup-v2` | `backend/app/llm/prompts.py` | 질문 배열 |
| 답변 생성 | `cover-generate-v6` | 위 파일 + `guide.py` | 텍스트 |
| 검증 | `verify-v3` | `backend/app/llm/prompts.py` | 문장별 주장 |
| 빈 주장 분류 | (verify-v3에 포함) | `backend/app/llm/prompts.py` | 문장별 사실 여부 |

전후 비교 결과는 [progress.md](progress.md)의 "프롬프트 비교 결과"에 있다.

## API (LLM 흐름)

모든 응답은 camelCase JSON이다. LLM을 부르는 요청은 바로 응답하고 처리는 뒤에서 이어진다. 화면은 상태가 `running`이 아닐 때까지 조회한다(재시도까지 겹치면 Cloudflare의 응답 대기 제한을 넘을 수 있다).

| 요청 | 본문 | 응답 |
|---|---|---|
| `POST /api/imports/extract` | 파일(5MB 이하 PDF·DOCX·TXT·MD, DOCX는 압축을 풀어 10MB 이하) | `{text, fileName}`, 저장하지 않음. 동의 불필요 |
| `POST /api/imports` | `{content, fileName}` (1~50,000자) | 201 `{id}` |
| `GET /api/imports` | | 끝나지 않은 가져오기 `{id, name, status}` 목록. 경험이 없는 최근 5건 가운데 `done`이 아닌 것 |
| `GET /api/imports/{id}` | | `{status: "running"\|"questions"\|"done"\|"failed", questions, experiences}` |
| `POST /api/imports/{id}/answers` | `{answers: {key: 답}}` | 204 |
| `POST /api/imports/{id}/retry` | | 204 |
| `POST /api/cover-letters` | `{question, charLimit, charLimitUnit, posting}` (문항 1~2,000자, 공고 20,000자. 기준은 `with_spaces`(기본)·`without_spaces` 100~5,000, `bytes` 200~10,000) | 201 `{id}` |
| `GET /api/cover-letters/guides` | | 문항 유형별 `{type, asks, flow, tip, avoid}` 목록(`guide.py`). 로그인만 필요 |
| `GET /api/cover-letters/{id}/pending` | | `{status: "running"\|"choose"\|"answer"\|"done"\|"failed", choice, questions}` |
| `POST /api/cover-letters/{id}/choose` | `{ids}` (1~10개) | 204 |
| `POST /api/cover-letters/{id}/answers` | `{answers}` (최대 3개, 빈 목록은 건너뛰기) | 204 |
| `POST /api/cover-letters/{id}/retry` | | 204 |
