import { type ReactNode, useState } from "react";
import { Link, useParams } from "react-router";
import { type CoverLetter, type CoverPending, type Decision, type Unused, api, useAction, useApi } from "../api";
import { UNITS, charCount, missingChars } from "../count";
import { Failed, Field, Loaded, Steps, Waiting, submit } from "../ui";
import { STEPS } from "./cover-letters";

const DECISIONS: Record<Decision, string> = { delete: "삭제", evidence: "근거 추가", keep: "유지" };
const MAX_PICKS = 10;

export function CoverLetterPage() {
  const { id } = useParams();
  const path = `/api/cover-letters/${id}`;
  const pending = useApi<CoverPending>(`${path}/pending`, (d) => d?.status === "running" && 2000);
  // Read again once the run is done: the copy from before the run has no content.
  const cover = useApi<CoverLetter>(path, (d) => d?.content === null && pending.data?.status === "done" && 1000);
  return (
    <Loaded query={cover}>
      {(c) => (
        <Loaded query={pending}>
          {(p) => (
            <main className="real-cover-page" key={c.id}>
              <Link className="quiet-link back-link" to="/cover-letters">
                ← 자소서 목록
              </Link>
              <div className="real-cover-head">
                <span>
                  {c.charLimitUnit !== "bytes" && `${UNITS[c.charLimitUnit].label} `}
                  {c.charLimit}
                  {UNITS[c.charLimitUnit].suffix} 제한
                </span>
                <h1>자소서 답변</h1>
                <p>{c.question}</p>
              </div>
              <Steps labels={STEPS} current={c.content === null ? 1 : 2} />
              <Body cover={c} pending={p} path={path} />
            </main>
          )}
        </Loaded>
      )}
    </Loaded>
  );
}

function Body({ cover, pending, path }: { cover: CoverLetter; pending: CoverPending; path: string }) {
  const retry = useAction(() => api(`${path}/retry`, "POST"));
  if (cover.content !== null) return <Result cover={cover} content={cover.content} path={path} />;
  if (pending.status === "choose" && pending.choice) return <Choose choice={pending.choice} path={path} />;
  if (pending.status === "answer") return <Answer questions={pending.questions} path={path} />;
  if (pending.status === "failed")
    return (
      <div className="card">
        <p>서비스가 작동하지 않습니다. 잠시 후 다시 시도해 주세요. 문항은 저장되어 있습니다.</p>
        <button type="button" disabled={retry.isPending} onClick={() => retry.mutate()}>
          다시 시도
        </button>
        <Failed error={retry.error} />
      </div>
    );
  return <Waiting>AI가 처리하고 있습니다.</Waiting>;
}

function Choose({ choice, path }: { choice: NonNullable<CoverPending["choice"]>; path: string }) {
  const picks = new Map(choice.picks.map((p) => [p.id, p]));
  const [selected, setSelected] = useState(() => new Set(picks.keys()));
  const choose = useAction(() => api(`${path}/choose`, "POST", { ids: [...selected] }));
  if (choice.options.length === 0)
    return (
      <div className="card">
        <p>쓸 수 있는 경험이 없습니다. 경험을 먼저 추가해 주세요. 내가 한 일이 빈 스토리는 쓰지 않습니다.</p>
        <Link to="/experiences">경험 목록</Link>
      </div>
    );
  const requirements = choice.requirements ?? [];
  const options = [...choice.options].sort((a, b) => Number(picks.has(b.id)) - Number(picks.has(a.id)));
  const toggle = (id: string) => setSelected((s) => (s.has(id) ? new Set([...s].filter((x) => x !== id)) : new Set([...s, id])));
  return (
    <>
      {requirements.length > 0 && (
        <div className="real-requirements">
          <span>공고 핵심 역량</span>
          {requirements.map((r) => (
            <em key={r}>{r}</em>
          ))}
        </div>
      )}
      <div className="real-cover-grid">
        <section>
          <div className="real-list-head">
            <h2>내 경험</h2>
            <span>추천 경험이 먼저 표시돼요</span>
          </div>
          <form onSubmit={submit(() => choose.mutate())}>
            <div className="real-options">
              {options.map((o) => {
                const pick = picks.get(o.id);
                return (
                  <label className="real-option" key={o.id}>
                    <input type="checkbox" checked={selected.has(o.id)} onChange={() => toggle(o.id)} />
                    <span>
                      <b>{o.label}</b>
                      {o.drafts > 0 && <small>확인하지 않은 AI 초안 {o.drafts}칸</small>}
                      {pick && <small>추천 이유 · {pick.reason}</small>}
                      {pick?.evidence && <small>관련 문장 · “{pick.evidence}”</small>}
                      {!!pick?.requirements?.length && <small>연결 역량 · {pick.requirements.join(" · ")}</small>}
                    </span>
                  </label>
                );
              })}
            </div>
            <button
              className="real-continue"
              type="submit"
              disabled={choose.isPending || selected.size === 0 || selected.size > MAX_PICKS}
            >
              선택한 경험으로 계속 <span>→</span>
            </button>
            <Failed error={choose.error} />
          </form>
        </section>
        <aside className="real-selected" aria-live="polite">
          <h2>선택한 경험</h2>
          <b className="real-count">{selected.size}</b>
          <span>{selected.size > MAX_PICKS ? `${MAX_PICKS}개까지 고를 수 있어요` : "개 경험을 골랐어요"}</span>
          {options
            .filter((o) => selected.has(o.id))
            .map((o) => (
              <p key={o.id}>{o.label}</p>
            ))}
          <div>고른 경험만 답변의 근거로 씁니다.</div>
        </aside>
      </div>
    </>
  );
}

function Answer({ questions, path }: { questions: string[]; path: string }) {
  const answer = useAction((answers: FormDataEntryValue[]) => api(`${path}/answers`, "POST", { answers }));
  return (
    <form className="card narrow" onSubmit={submit((form) => answer.mutate(form.getAll("answer")))}>
      <h2>쓰기 전에 몇 가지만 묻습니다</h2>
      <p>아는 것만 답하고, 모르면 비워 두세요. 답한 내용은 이 자소서의 근거로만 씁니다.</p>
      {questions.map((q) => (
        <Field key={q} label={q} name="answer" rows={3} maxLength={2000} />
      ))}
      <div className="form-actions">
        <button type="submit" disabled={answer.isPending}>
          답하고 쓰기
        </button>
        <button type="button" className="secondary" disabled={answer.isPending} onClick={() => answer.mutate([])}>
          건너뛰고 쓰기
        </button>
      </div>
      <Failed error={answer.error} />
    </form>
  );
}

function Result({ cover, content, path }: { cover: CoverLetter; content: string; path: string }) {
  const complete = useAction(() => api(`${path}/completed`, "PUT", { done: !cover.completedAt }));
  const count = charCount(content);
  const missing = missingChars(content, cover.charLimit, cover.charLimitUnit);
  const over = count[cover.charLimitUnit] - cover.charLimit;
  const unit = UNITS[cover.charLimitUnit];
  const undecided = cover.verification?.some((v) => !v.grounded && !v.decision);
  return (
    <div className="narrow">
      <article className="card answer">
        {content.split("\n").map((line, i) => (
          <p key={i}>{line}</p>
        ))}
        <p className="answer-count">
          {unit.label} {count[cover.charLimitUnit]} / {cover.charLimit}
          {cover.charLimitUnit !== "bytes" && "자"}
          {cover.charLimitUnit !== "with_spaces" && ` · 공백 포함 ${count.with_spaces}자`}
          {cover.charLimitUnit !== "without_spaces" && ` · 공백 제외 ${count.without_spaces}자`}
        </p>
        <Copy key={content} text={content} />
      </article>
      {over > 0 && (
        <p className="notice" role="alert">
          제한보다 {over}
          {unit.suffix} 많습니다. 지원서에 옮긴 뒤 줄여 주세요.
        </p>
      )}
      {missing > 0 && (
        <p className="notice">
          {missing}
          {unit.suffix} 부족합니다. 근거가 없는 내용은 채우지 않았습니다.{" "}
          <Link to="/cover-letters" state={cover}>
            경험을 더 선택해 다시 만들거나
          </Link>{" "}
          <Link to="/experiences">경험에 내용을 보충해</Link> 주세요.
        </p>
      )}
      <Flagged cover={cover} path={path} />
      <UnusedKeywords path={path} />
      <div className="card">
        <p>
          {cover.completedAt
            ? "실제 지원에 쓸 문항으로 완성 표시했습니다."
            : "실제 지원에 쓸 답변이 됐으면 완성으로 표시해 주세요."}
        </p>
        <div className="form-actions">
          <button
            type="button"
            className={undecided || cover.completedAt ? "secondary" : ""}
            disabled={complete.isPending}
            onClick={() => complete.mutate()}
          >
            {cover.completedAt ? "완성 표시 취소" : "이 문항 완성"}
          </button>
          <Link className="quiet-link" to="/cover-letters" state={cover}>
            같은 문항 다시 쓰기
          </Link>
        </div>
        <Failed error={complete.error} />
      </div>
    </div>
  );
}

function Copy({ text }: { text: string }) {
  const [status, setStatus] = useState("");
  const copy = () =>
    navigator.clipboard.writeText(text).then(
      () => setStatus("복사했습니다."),
      () => setStatus("복사하지 못했습니다. 답변을 직접 선택해 복사해 주세요."),
    );
  return (
    <div className="form-actions">
      <button type="button" className="secondary" onClick={copy}>
        답변 복사
      </button>
      <span role="status">{status}</span>
    </div>
  );
}

function UnusedKeywords({ path }: { path: string }) {
  const unused = useApi<Unused[]>(`${path}/unused`).data ?? [];
  if (unused.length === 0) return null;
  return (
    <section className="card">
      <h2>답변에 안 쓴 역량</h2>
      <p>공고가 찾는 역량이고 내 경험에도 있지만, 답변에는 나오지 않습니다.</p>
      <ul className="plain-list unused">
        {unused.map((u) => (
          <li key={u.name}>
            <b>{u.name}</b>
            {u.experiences.map((e) => (
              <Link key={e.id} to={`/experiences/${e.id}`}>
                {e.title}
              </Link>
            ))}
          </li>
        ))}
      </ul>
    </section>
  );
}

function Flagged({ cover, path }: { cover: CoverLetter; path: string }) {
  const flagged = (cover.verification ?? []).map((v, i) => ({ v, i })).filter(({ v }) => !v.grounded);
  const decide = useAction((form: FormData) =>
    api(`${path}/decisions`, "POST", {
      decisions: Object.fromEntries(
        flagged.flatMap(({ i }) => {
          const decision = form.get(`d:${i}`);
          return decision ? [[i, { decision, evidence: form.get(`e:${i}`) ?? "" }]] : [];
        }),
      ),
    }),
  );
  if (flagged.length === 0) return null;
  return (
    <section>
      <h2>근거를 찾지 못한 문장 {flagged.length}개</h2>
      <p>경력 DB에서 근거 인용을 찾지 못한 문장입니다. 문장마다 처리 방법을 골라 주세요.</p>
      <form className="decisions" onSubmit={submit(decide.mutate)}>
        {flagged.map(({ v, i }) => {
          const unsupported = v.claims.filter((c) => !c.supported || !c.quote).map((c) => c.text);
          return (
            <div className="card" key={i}>
              <div className="flagged-sentence">{v.text}</div>
              {unsupported.length > 0 && <p>확인되지 않은 주장: {unsupported.join(", ")}</p>}
              {v.decision ? (
                <p>
                  처리: {DECISIONS[v.decision]}
                  {v.evidence && ` — ${v.evidence}`}
                </p>
              ) : (
                <DecisionFields index={i} sentence={v.text} />
              )}
            </div>
          );
        })}
        {flagged.some(({ v }) => !v.decision) && (
          <button type="submit" disabled={decide.isPending}>
            처리 저장
          </button>
        )}
        <Failed error={decide.error} />
      </form>
    </section>
  );
}

function DecisionFields({ index, sentence }: { index: number; sentence: string }): ReactNode {
  const [decision, setDecision] = useState<string>();
  return (
    <fieldset className="decisions-set" aria-label={`처리 방법: ${sentence}`}>
      <div className="decision-row">
        {Object.entries(DECISIONS).map(([value, label]) => (
          <label className="decision" key={value}>
            <input
              type="radio"
              name={`d:${index}`}
              value={value}
              checked={decision === value}
              onChange={() => setDecision(value)}
            />
            <span>{label}</span>
          </label>
        ))}
      </div>
      {decision === "evidence" && (
        <Field label="근거" hint="이 문장이 사실임을 보여 주는 내용" name={`e:${index}`} rows={2} maxLength={2000} required />
      )}
    </fieldset>
  );
}
