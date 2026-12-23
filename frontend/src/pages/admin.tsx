import type { ReactNode } from "react";
import { Link, NavLink, useParams } from "react-router";
import { api, useAction, useApi } from "../api";
import { type Bar, DayBars, ItemBars, Table } from "../charts";
import { Failed, Field, Loaded, PageHead, submit } from "../ui";

type Usage = {
  name: string;
  calls: number;
  failed: number;
  inputTokens: number;
  outputTokens: number;
  avgMs: number;
  costUsd: number | null;
  estimated: boolean;
};
type Overview = {
  users: number;
  usersWithCompleted: number;
  completedLetters: number;
  days: (Usage & { errors: number })[];
};
type UserRow = {
  id: string;
  email: string | null;
  stage: keyof typeof STAGES;
  completed: number;
  lastVisit: string | null;
  termsAccepted: boolean;
};
type UserTexts = {
  email: string | null;
  sources: { id: string; fileName: string | null; content: string; createdAt: string }[];
  letters: { id: string; question: string; content: string | null; completedAt: string | null; createdAt: string }[];
};
type AdminError = {
  kind: keyof typeof KINDS;
  id: string;
  email: string | null;
  error: string;
  createdAt: string;
  unresolved: boolean;
};
type Settings = { dailyLimit: number; aiEnabled: boolean; notice: string; model: string; models: string[] };
type Visits = {
  days: { name: string; visitors: number }[];
  recent: { id: string; email: string | null; path: string; ip: string; createdAt: string }[];
};

const STAGES = {
  joined: "가입",
  terms: "약관 수락",
  consent: "AI 동의",
  experience: "경험",
  letter: "자소서",
  completed: "완성",
};
const KINDS = { import: "가져오기", cover_letter: "자소서" };
const STEPS: Record<string, string> = {
  decompose: "경험 분해",
  analyze: "공고 분석",
  recommend: "경험 추천",
  ask: "추가 질문",
  generate: "답변 생성",
  verify: "검증",
};
const RATES = {
  acceptanceRate: ["표시 수락률", "근거 없음 표시 중 삭제하거나 근거를 추가한 비율"],
  pickHitRate: ["추천 적중률", "추천한 경험 중 실제로 고른 비율"],
  bestForPickHitRate: ["맞는 문항을 적은 스토리의 적중률", "'맞는 문항'을 적은 스토리 추천 중 고른 비율"],
  followUpAnswerRate: ["추가 질문 답변율", "추가 질문 중 답한 비율"],
} as const;

const tabs = [
  ["/admin", "대시보드"],
  ["/admin/users", "사용자"],
  ["/admin/usage", "AI 사용량"],
  ["/admin/errors", "오류"],
  ["/admin/visits", "접속 기록"],
  ["/admin/quality", "품질 지표"],
  ["/admin/settings", "설정"],
] as const;

const number = (n: number) => n.toLocaleString("ko-KR");
// The API counts days in Korea, so times are shown there too.
const when = (utc: string) => new Date(`${utc}Z`).toLocaleString("ko-KR", { timeZone: "Asia/Seoul" });
const cost = (u: Pick<Usage, "costUsd" | "estimated">) =>
  u.costUsd === null ? "단가를 모르는 모델 포함" : `$${u.costUsd.toFixed(4)}${u.estimated ? " (추정)" : ""}`;
const total = (days: Usage[]) => ({
  costUsd: days.some((d) => d.costUsd === null) ? null : days.reduce((sum, d) => sum + d.costUsd!, 0),
  estimated: days.some((d) => d.estimated),
});

const callDays = (days: Usage[]) => (
  <DayBars
    title="AI 호출"
    total={`합계 ${number(days.reduce((sum, d) => sum + d.calls, 0))}회, 하루 최대 ${number(Math.max(...days.map((d) => d.calls)))}회`}
    days={days.map((d) => ({ name: d.name, value: d.calls, text: `${number(d.calls)}회${d.failed ? ` (실패 ${d.failed})` : ""}` }))}
  />
);
const costDays = (days: Usage[]) => (
  <DayBars
    title="AI 비용"
    total={`합계 ${cost(total(days))}`}
    days={days.map((d) => ({ name: d.name, value: d.costUsd ?? 0, text: cost(d) }))}
  />
);
const errorDays = (days: Overview["days"]) => (
  <DayBars
    title="AI 처리 오류"
    total={`합계 ${number(days.reduce((sum, d) => sum + d.errors, 0))}건`}
    days={days.map((d) => ({ name: d.name, value: d.errors, text: `${number(d.errors)}건` }))}
  />
);

// Not linked from the menu. The API answers 404 to everyone but the admin, so others see "not found".
// The tabs come with the data: drawn earlier, they would tell others that an admin page exists.
function Admin<T>(props: { path: string; title: ReactNode; about: string; children: (data: T) => ReactNode }) {
  return (
    <Loaded query={useApi<T>(`/api/admin/${props.path}`)}>
      {(data) => (
        <main>
          <nav className="admin-tabs" aria-label="관리자 메뉴">
            {tabs.map(([to, label]) => (
              <NavLink key={to} to={to} end={to === "/admin"} className={({ isActive }) => (isActive ? "is-active" : "")}>
                {label}
              </NavLink>
            ))}
          </nav>
          <PageHead title={props.title}>{props.about}</PageHead>
          {props.children(data)}
        </main>
      )}
    </Loaded>
  );
}

function Summary({ items }: { items: [label: string, value: string][] }) {
  return (
    <div className="library-summary admin-summary">
      {items.map(([label, value]) => (
        <div key={label}>
          <b>{value}</b>
          <span>{label}</span>
        </div>
      ))}
    </div>
  );
}

export function AdminOverviewPage() {
  return (
    <Admin<Overview> path="overview" title="대시보드" about="최근 30일입니다. 날짜는 한국 시간으로 나눕니다.">
      {({ days, ...counts }) => {
        const today = days.at(-1)!;
        return (
          <>
            <Summary
              items={[
                ["사용자", `${number(counts.users)}명`],
                ["완성한 사용자", `${number(counts.usersWithCompleted)}명`],
                ["완성한 자소서", `${number(counts.completedLetters)}건`],
                ["오늘 AI 호출", `${number(today.calls)}회`],
                ["오늘 AI 비용", cost(today)],
                ["오늘 오류", `${number(today.errors)}건`],
              ]}
            />
            {callDays(days)}
            {costDays(days)}
            {errorDays(days)}
          </>
        );
      }}
    </Admin>
  );
}

export function AdminUsersPage() {
  return (
    <Admin<UserRow[]> path="users" title="사용자" about="단계는 가장 멀리 간 곳입니다. 본문은 약관을 수락한 사용자만 열 수 있습니다.">
      {(users) => (
        <section className="card">
          <Table
            head={["이메일", "단계", "완성", "마지막 접속"]}
            numeric={[2]}
            rows={users.map((u) => ({
              key: u.id,
              cells: [
                u.termsAccepted ? <Link to={`/admin/users/${u.id}`}>{u.email ?? u.id}</Link> : (u.email ?? u.id),
                STAGES[u.stage],
                `${number(u.completed)}건`,
                u.lastVisit ? when(u.lastVisit) : "기록 없음",
              ],
            }))}
          />
        </section>
      )}
    </Admin>
  );
}

export function AdminUserPage() {
  const { id } = useParams();
  return (
    <Admin<UserTexts> path={`users/${id}`} title="사용자 본문" about="이력서 원문과 자소서입니다. 문제를 확인할 때만 열어 주세요.">
      {(user) => (
        <>
          <p>{user.email}</p>
          <section className="card user-texts">
            <h2>이력서 원문</h2>
            {user.sources.length === 0 && <p>가져온 이력서가 없습니다.</p>}
            {user.sources.map((s) => (
              <details key={s.id}>
                <summary>
                  {s.fileName ?? "붙여넣은 글"} <small>{when(s.createdAt)}</small>
                </summary>
                <p>{s.content}</p>
              </details>
            ))}
            <h2>자소서</h2>
            {user.letters.length === 0 && <p>작성한 자소서가 없습니다.</p>}
            {user.letters.map((l) => (
              <details key={l.id}>
                <summary>
                  {l.question} <small>{when(l.createdAt)}{l.completedAt && " · 완성"}</small>
                </summary>
                <p>{l.content ?? "아직 답변이 없습니다."}</p>
              </details>
            ))}
          </section>
        </>
      )}
    </Admin>
  );
}

const usageBars = (rows: Usage[], names: Record<string, string> = {}): Bar[] =>
  rows.map((u) => ({
    name: names[u.name] ?? u.name,
    value: u.calls,
    text: `${number(u.calls)}회 · ${cost(u)}`,
    detail: `입력 ${number(u.inputTokens)} · 출력 ${number(u.outputTokens)}토큰 · 평균 ${(u.avgMs / 1000).toFixed(1)}초 · 실패 ${number(u.failed)}회`,
  }));

export function AdminUsagePage() {
  return (
    <Admin<{ days: Usage[]; steps: Usage[]; users: Usage[] }>
      path="usage"
      title="AI 사용량"
      about="최근 30일입니다. 비용은 토큰 수에 공식 단가를 곱한 값이라 청구서와 조금 다를 수 있습니다."
    >
      {(usage) => (
        <>
          {callDays(usage.days)}
          {costDays(usage.days)}
          <ItemBars title="단계별 호출" items={usageBars(usage.steps, STEPS)} empty="호출이 없습니다." />
          <ItemBars title="사용자별 호출" items={usageBars(usage.users)} empty="호출이 없습니다." />
        </>
      )}
    </Admin>
  );
}

export function AdminErrorsPage() {
  const overview = useApi<Overview>("/api/admin/overview").data;
  return (
    <Admin<AdminError[]> path="errors" title="AI 처리 오류" about="가져오기와 자소서의 AI 처리 실패입니다. 90일 동안 보관합니다.">
      {(errors) => (
        <>
          {overview && errorDays(overview.days)}
          <ItemBars
            title="종류"
            empty="오류가 없습니다."
            items={Object.entries(KINDS)
              .map(([kind, name]) => ({ name, value: errors.filter((e) => e.kind === kind).length }))
              .filter((i) => i.value > 0)
              .map((i) => ({ ...i, text: `${number(i.value)}건` }))}
          />
          {errors.length > 0 && (
            <section className="card">
              <h2>이력</h2>
              <ul className="plain-list">
                {errors.map((e) => (
                  <li key={e.id + e.createdAt} className="admin-error">
                    {e.error}
                    <small>
                      {KINDS[e.kind]} · {e.email} · {when(e.createdAt)} · {e.unresolved ? "아직 실패 상태" : "해결됨"} · {e.id}
                    </small>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </Admin>
  );
}

export function AdminVisitsPage() {
  return (
    <Admin<Visits> path="visits" title="접속 기록" about="약관을 수락한 사용자만 기록하고 90일 동안 보관합니다.">
      {({ days, recent }) => (
        <>
          <DayBars
            title="접속한 사용자"
            total={`하루 최대 ${number(Math.max(...days.map((d) => d.visitors)))}명`}
            days={days.map((d) => ({ name: d.name, value: d.visitors, text: `${number(d.visitors)}명` }))}
          />
          <section className="card">
            <h2>최근 기록</h2>
            {recent.length === 0 ? (
              <p>접속 기록이 없습니다.</p>
            ) : (
              <Table
                head={["시각", "이메일", "화면", "IP"]}
                rows={recent.map((v) => ({ key: v.id, cells: [when(v.createdAt), v.email, v.path, v.ip] }))}
              />
            )}
          </section>
        </>
      )}
    </Admin>
  );
}

export function AdminQualityPage() {
  return (
    <Admin<Record<string, number | null>> path="quality" title="품질 지표" about="전체 기간입니다. app.metrics 명령과 같은 값입니다.">
      {(q) => (
        <>
          <Summary
            items={[
              ["완성한 사용자", `${number(q.usersWithCompleted ?? 0)} / ${number(q.users ?? 0)}명`],
              ["완성한 자소서", `${number(q.completedLetters ?? 0)}건`],
              ["근거 없음 표시", `${number(q.flaggedSentences ?? 0)}문장`],
              ["처리한 표시", `${number(q.decided ?? 0)}문장`],
            ]}
          />
          <ItemBars
            title="비율"
            max={1}
            empty=""
            items={Object.entries(RATES).map(([key, [name, detail]]) => {
              const rate = q[key] ?? null;
              return { name, value: rate ?? 0, text: rate === null ? "자료 없음" : `${Math.round(rate * 100)}%`, detail };
            })}
          />
        </>
      )}
    </Admin>
  );
}

export function AdminSettingsPage() {
  const save = useAction((body: Omit<Settings, "models">) => api("/api/admin/settings", "PUT", body));
  return (
    <Admin<Settings> path="settings" title="설정" about="저장하면 바로 적용됩니다. 처리 중인 AI 작업은 끝까지 진행됩니다.">
      {(s) => (
        <form
          className="narrow"
          onSubmit={submit((form) =>
            save.mutate({
              dailyLimit: Number(form.get("dailyLimit")),
              aiEnabled: form.has("aiEnabled"),
              notice: String(form.get("notice")),
              model: String(form.get("model")),
            }),
          )}
        >
          <p>
            <label>
              <input type="checkbox" name="aiEnabled" defaultChecked={s.aiEnabled} /> AI 기능 켜기
            </label>
          </p>
          <Field
            label="하루 AI 호출 한도"
            hint="사용자 한 명이 하루에 쓸 수 있는 횟수입니다. 자소서 1건에 4~6회, 가져오기에 1회를 씁니다."
            name="dailyLimit"
            type="number"
            min={1}
            max={1000}
            required
            defaultValue={s.dailyLimit}
          />
          <Field
            label="공지"
            hint="로그인한 사용자의 모든 화면 위쪽에 나옵니다. 비우면 사라집니다."
            name="notice"
            rows={3}
            maxLength={500}
            defaultValue={s.notice}
          />
          <label className="field">
            모델
            <small>
              바꾸면 시험 호출을 한 번 하고, 실패하면 아무것도 저장하지 않습니다. 프롬프트와 검증기는 gemini-3.5-flash-lite로만
              평가했습니다.
            </small>
            <select name="model" defaultValue={s.model}>
              {s.models.map((m) => (
                <option key={m}>{m}</option>
              ))}
            </select>
          </label>
          <div className="form-actions">
            <button type="submit" disabled={save.isPending}>
              저장
            </button>
            {save.isSuccess && <span role="status">저장했습니다.</span>}
          </div>
          <Failed error={save.error} detail />
        </form>
      )}
    </Admin>
  );
}
