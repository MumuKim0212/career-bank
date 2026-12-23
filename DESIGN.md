# Design — career-db

잠긴 디자인 시스템입니다. 화면은 이 문서를 따르고, 바꿀 때는 이 문서부터 고칩니다.
색, 폰트, 모션, 레이아웃 값은 [design/tokens.css](design/tokens.css)가 기준이며 이 문서에 값을 복사하지 않습니다.

## System
- Genre · modern-minimal (차분한 업무용 도구)
- Structure · 상단 내비 + 중앙 읽기 컬럼. 랜딩 페이지 구조가 아니라 앱 셸
- Theme · custom (vibe: "차분한 작업대, 밝은 회녹색, 절제된 초록 한 가지")
- Axes · light / grotesk-sans / chromatic-green
- Tone · 신뢰감과 스캔 용이성. 장식 대신 간격, 타이포, 초록 강조 하나로 위계를 만든다

## Tokens
- 파일: `design/tokens.css` (`design/v2.css`가 import). 스타일은 `var(--color-*)`, `var(--font-*)`만 참조하고 hex를 직접 쓰지 않는다. 값이 필요하면 토큰을 먼저 추가한다.
- 브랜드: `primary`(주 행동, 선택 상태), `primary-hover`, `on-primary`, `focus`
- 면: `background`(페이지), `surface`(카드·폼), `selected`, `tint`, `fill`
- 글자: `text`, `text-secondary`, `muted`, `subtle`
- 선: `border`, `border-strong`
- 상태: `danger`, `warning`, `warning-bg`
- 서체: `--font-body`(DM Sans + 한글 시스템 폰트), `--font-mono`(DM Mono, 작은 메타 라벨 전용). `@fontsource` 패키지(`frontend/src/main.tsx`)로 로드한다
- 모션: `--ease-out`, `--dur-fast`(150ms)
- 레이아웃: `--content-width`(1100px)

## Layout
- 본문은 `--content-width` 안에서 가운데 정렬. 상단 내비는 모든 화면에 유지.
- 작업 순서를 따른다: 페이지 제목, 진행 단계, 질문, 경험 목록과 선택 요약.
- 데스크톱은 넓은 목록 열과 좁은 요약 열(약 1.6:1). 760px 이하는 한 열로 쌓고 선택 요약을 목록 앞에 둔다.
- 여백은 8px 배수를 기본으로, 큰 구획 사이는 24~32px.
- 그리드 열은 `minmax(0,1fr)`을 쓴다. 긴 텍스트가 열을 밀어내지 않게 한다. `html`·`body`는 `overflow-x: clip`.

## Typography
- 본문 13~15px, 섹션 제목 18px, 페이지 제목 28~30px, 홈 제목 38px(모바일 30px).
- **글자 최소 크기 12px.** 한글은 11px 이하에서 읽기 어렵다.
- 영어 대문자 eyebrow(`CAREER DB`, `MY PAGE` 같은 위 라벨)와 `01 ·` 번호 라벨은 쓰지 않는다. 한국어 UI에는 한국어 제목과 한 줄 설명으로 충분하다.
- 제목은 이탤릭을 쓰지 않는다. 강조는 굵기와 색으로 한다.

## Components
- **진행 단계:** 3단계. 완료·현재 상태는 색만이 아니라 글자 굵기로도 구분한다.
- **질문 패널:** `surface` 배경, `border`, 반경 10px. 질문 본문이 가장 눈에 띄고 메타는 보조.
- **경험 옵션:** 행 전체가 버튼. 선택 시 초록 테두리와 체크. hover는 테두리나 배경색만 바꾼다. 위로 뜨거나 그림자는 쓰지 않는다.
- **선택 요약:** 개수, 고른 경험 이름, 연결 역량, 주 행동 하나.
- **홈 메뉴:** 같은 크기 카드를 나열하지 않고 구분선이 있는 행 목록으로 둔다.
- **주 버튼:** 초록 채움, 흰 글자, 높이 44px 이상, 화면당 하나. 삭제처럼 되돌릴 수 없는 행동만 `danger`.
- **공지:** 상단 내비 바로 아래 한 줄. `warning-bg` 배경에 `text` 글자, 글자만 넣는다.
- **그래프(관리자 화면):** 날짜별 세로 막대와 항목별 가로 막대 두 가지만 쓴다(`frontend/src/charts.tsx`). 그래프 하나에 값 하나만 그리고, 막대는 모두 `primary` 한 색이다. 값의 크기가 다르면 축을 둘로 나누지 않고 그래프를 나눈다. 막대 사이는 2px, 끝은 4px 둥글게, 바탕선은 `border`.
- **그래프의 값:** 색이나 길이만으로 전하지 않는다. 가로 막대는 값을 항상 옆에 적고, 세로 막대는 합계와 최댓값을 위에 적고 날짜별 값을 접힌 표로 둔다. 글자는 막대 색이 아니라 글자 색을 쓴다.
- **표:** 머리글은 `muted` 12px, 행 사이는 `border` 한 줄. 숫자는 오른쪽 정렬. 좁은 화면에서는 표만 옆으로 스크롤하고 페이지는 넘치지 않게 한다.
- **Focus:** 2px `focus` 윤곽선, 오프셋 2px. 키보드로 모두 조작 가능해야 한다.
- 반경은 컨트롤 6~7px, 카드 9~10px, 칩 999px. 새로 만들 때 이 범위를 벗어나지 않는다.

## Motion stance
- 색 전환(`background-color`, `border-color`)만, `--dur-fast`와 `--ease-out`으로. 위치, 크기를 움직이는 효과는 쓰지 않는다.
- 위치 이동이 없으므로 `prefers-reduced-motion` 전용 규칙은 두지 않는다. 이동하는 모션을 추가하면 같은 변경에서 reduced-motion 분기를 함께 넣는다.

## Content
- 제목은 짧고 구체적으로. 제목을 섹션 제목이나 도움말에 반복하지 않는다.
- 근거가 있는 경험을 보여주고, 선택 이유는 한 줄로 설명한다.
- 항상 `—`로 남는 통계 칸처럼 값이 없는 UI를 두지 않는다. 데이터가 생길 때 추가한다.
- 이모지 아이콘, 장식 그라디언트, 글라스 효과, 피드백 없는 모션은 쓰지 않는다. 아이콘 문자는 일반 `+`, `→`, `✓`.

## Application shell
- 상단 고정 내비(경험 · 가져오기 · 수치 확인 · 자소서), 본문 읽기 컬럼, `surface` 폼과 목록, 일관된 입력창과 버튼.
- 화면 작업은 React 앱(`frontend/`)에서 한다.
- 스타일 파일: `design/v2.css`(셸, 공용), `v2-existing.css`(범용 폼·버튼), `v2-home.css`, `v2-real-cover.css`, `v2-claims.css`, `v2-app.css`(React 앱 전용: 두 열 배치, 카드, 입력칸, 초안 표시, 대기·오류 안내, 자소서 결과, 관리자 화면의 그래프와 표). 우선순위는 셀렉터 특이도로 맞추고 `!important`는 쓰지 않는다.
