import { type ReactNode, useState } from "react";
import { Link, useParams } from "react-router";
import {
  type CoverLetter,
  type CoverPending,
  type Decision,
  type ExperienceItem,
  type Story,
  type Unused,
  api,
  useAction,
  useApi,
} from "../api";
import { UNITS, charCount, missingChars } from "../count";
import { answerRows } from "../text";
import { Failed, Field, Icon, Loaded, Mark, PageHead, Steps, Waiting, submit } from "../ui";
import { STEPS } from "./cover-letters";

const DECISIONS: Record<Decision, string> = { delete: "삭제", evidence: "근거 추가", keep: "유지" };
const KINDS = { bad: "근거 없는 문장", ok: "원문과 일치", none: "사실 주장 없음", done: "직접 처리한 문장" };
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
            <main key={c.id}>
              <PageHead
                title={c.question}
                back={["/cover-letters", "자소서 목록"]}
                action={<Steps labels={STEPS} current={c.content === null ? 1 : 2} />}
              >
                {c.content === null &&
                  `${c.charLimitUnit === "bytes" ? "" : `${UNITS[c.charLimitUnit].label} `}${c.charLimit}${UNITS[c.charLimitUnit].suffix} 제한`}
              </PageHead>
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
      <div className="empty">
        <h2>답변을 만들지 못했습니다.</h2>
        <p>서비스가 작동하지 않습니다. 잠시 후 다시 시도해 주세요. 문항은 저장되어 있습니다.</p>
        <div className="actions">
          <button type="button" disabled={retry.isPending} onClick={() => retry.mutate()}>
            다시 시도
          </button>
        </div>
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
      <div className="empty">
        <h2>쓸 수 있는 경험이 없습니다.</h2>
        <p>경험을 먼저 추가해 주세요. 내가 한 일이 빈 스토리는 쓰지 않습니다.</p>
        <div className="actions">
          <Link className="button" to="/experiences">
            경험 목록
          </Link>
        </div>
      </div>
    );
  const requirements = choice.requirements ?? [];
  const options = [...choice.options].sort((a, b) => Number(picks.has(b.id)) - Number(picks.has(a.id)));
  const toggle = (id: string) => setSelected((s) => (s.has(id) ? new Set([...s].filter((x) => x !== id)) : new Set([...s, id])));
  return (
    <>
      {requirements.length > 0 && (
        <p className="requirements">
          공고가 찾는 역량: <strong>{requirements.join(", ")}</strong>
        </p>
      )}
      <form className="two-col" onSubmit={submit(() => choose.mutate())}>
        <section className="review">
          <header>
            <h2>내 경험</h2>
            <p>추천한 경험이 먼저 나옵니다.</p>
          </header>
          {options.map((o) => {
            const pick = picks.get(o.id);
            return (
              <label className="option" key={o.id}>
                <input type="checkbox" checked={selected.has(o.id)} onChange={() => toggle(o.id)} />
                <span>
                  <b>{o.label}</b>
                  {pick && <span>{pick.reason}</span>}
                  {pick?.evidence && <q>{pick.evidence}</q>}
                  {!!pick?.requirements?.length && <small>연결 역량: {pick.requirements.join(", ")}</small>}
                  {o.drafts > 0 && <small className="is-draft">확인하지 않은 AI 초안 {o.drafts}칸</small>}
                </span>
              </label>
            );
          })}
        </section>
        <aside className="pick" aria-live="polite">
          <h2>고른 경험 {selected.size}개</h2>
          <ul>
            {options
              .filter((o) => selected.has(o.id))
              .map((o) => (
                <li key={o.id}>{o.label}</li>
              ))}
          </ul>
          <p>{selected.size > MAX_PICKS ? `${MAX_PICKS}개까지 고를 수 있습니다.` : "고른 경험만 답변의 근거로 씁니다."}</p>
          <button type="submit" disabled={choose.isPending || selected.size === 0 || selected.size > MAX_PICKS}>
            이 경험으로 쓰기
          </button>
          <Failed error={choose.error} />
        </aside>
      </form>
    </>
  );
}

function Answer({ questions, path }: { questions: string[]; path: string }) {
  const answer = useAction((answers: FormDataEntryValue[]) => api(`${path}/answers`, "POST", { answers }));
  return (
    <form className="narrow" onSubmit={submit((form) => answer.mutate(form.getAll("answer")))}>
      <h2>쓰기 전에 몇 가지만 묻습니다.</h2>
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
  const rows = answerRows(cover);
  const undecided = rows.some((r) => r.kind === "bad");
  return (
    <div className="two-col answer">
      <section className="review">
        <ReviewHead key={content} text={content} checked={rows.length > 0} />
        {rows.length > 0 ? (
          rows.map((row, i) => <Sentence key={i} row={row} index={i} path={path} />)
        ) : (
          <div className="review-plain">
            {content.split("\n").map((line, i) => (
              <p key={i}>{line}</p>
            ))}
          </div>
        )}
      </section>
      <aside className="side">
        {rows.length > 0 && (
          <section>
            <h2>검사 결과</h2>
            <ul className="checks">
              {(Object.keys(KINDS) as (keyof typeof KINDS)[]).map((kind) => {
                const n = rows.filter((r) => r.kind === kind).length;
                return (
                  n > 0 && (
                    <li key={kind}>
                      <Mark kind={kind} />
                      {KINDS[kind]} <b>{n}</b>
                    </li>
                  )
                );
              })}
            </ul>
          </section>
        )}
        <Length cover={cover} content={content} />
        {!!cover.selection?.selected?.length && (
          <section>
            <h2>고른 경험</h2>
            <ul className="links">
              {cover.selection.selected.map((id) => (
                <li key={id}>
                  <Source id={id} />
                </li>
              ))}
            </ul>
          </section>
        )}
        <UnusedKeywords path={path} />
        <section className="finish">
          <p>
            {cover.completedAt
              ? "실제 지원에 쓸 답변으로 표시했습니다."
              : "실제 지원에 쓸 답변이 되면 완성으로 표시해 주세요."}
          </p>
          <button
            type="button"
            className={undecided || cover.completedAt ? "secondary" : ""}
            disabled={complete.isPending}
            onClick={() => complete.mutate()}
          >
            {cover.completedAt ? "완성 표시 취소" : "이 문항 완성"}
          </button>
          <Link to="/cover-letters" state={cover}>
            같은 문항 다시 쓰기
          </Link>
          <Failed error={complete.error} />
        </section>
      </aside>
    </div>
  );
}

function ReviewHead({ text, checked }: { text: string; checked: boolean }) {
  const [status, setStatus] = useState(checked ? "문장을 누르면 원문 근거가 열립니다." : "");
  const copy = () =>
    navigator.clipboard.writeText(text).then(
      () => setStatus("복사했습니다."),
      () => setStatus("복사하지 못했습니다. 답변을 직접 선택해 복사해 주세요."),
    );
  return (
    <header>
      <h2>답변 초안</h2>
      <p role="status">{status}</p>
      <button type="button" className="secondary" onClick={copy}>
        <Icon name="copy" />
        답변 복사
      </button>
    </header>
  );
}

function Sentence({ row, index, path }: { row: ReturnType<typeof answerRows>[number]; index: number; path: string }) {
  const className = [row.kind === "bad" && "is-bad", row.decision === "delete" && "is-deleted", row.starts && "starts-paragraph"]
    .filter(Boolean)
    .join(" ");
  return (
    <details className={className} open={row.kind === "bad"}>
      <summary>
        <span>{index + 1}</span>
        <Mark kind={row.kind} label={row.decision === "delete" ? "지운 문장" : KINDS[row.kind]} />
        <span>{row.text}</span>
      </summary>
      {row.kind === "bad" ? (
        <Decide claims={row.claims} index={index} path={path} />
      ) : row.decision ? (
        <p>
          {row.decision === "delete" && "답변에서 지운 문장입니다."}
          {row.decision === "keep" && "근거 없이 그대로 두기로 한 문장입니다."}
          {row.decision === "evidence" && `직접 추가한 근거: ${row.evidence}`}
        </p>
      ) : row.quotes.length > 0 ? (
        row.quotes.map(([quote, id]) => (
          <div className="proof" key={quote}>
            <blockquote>{quote}</blockquote>
            {id && <Source id={id} />}
          </div>
        ))
      ) : (
        <p>사실 주장이 없는 문장이라 대조하지 않았습니다.</p>
      )}
    </details>
  );
}

// The record behind a quote: "E:<experience>", "S:<story>" or "A:answers". Nothing is shown for one deleted since.
function Source({ id }: { id: string }) {
  const [kind, key] = id.split(":") as [string, string];
  if (kind === "A") return <span>이 문항에 답한 내용</span>;
  return kind === "S" ? <StorySource id={key} /> : <ExperienceSource id={key} to={`/experiences/${key}`} />;
}

function StorySource({ id }: { id: string }) {
  const story = useApi<Story>(`/api/stories/${id}`).data;
  return story ? (
    <ExperienceSource id={story.experienceId} to={`/stories/${id}`}>
      {" "}
      — {story.angle}
    </ExperienceSource>
  ) : null;
}

function ExperienceSource({ id, to, children }: { id: string; to: string; children?: ReactNode }) {
  const title = useApi<ExperienceItem[]>("/api/experiences").data?.find((e) => e.id === id)?.title;
  return title ? (
    <Link to={to}>
      {title}
      {children}
    </Link>
  ) : null;
}

function Decide({ claims, index, path }: { claims: { text: string; quote: string; supported: boolean }[]; index: number; path: string }) {
  const [decision, setDecision] = useState<string>();
  const decide = useAction((form: FormData) =>
    api(`${path}/decisions`, "POST", { decisions: { [index]: { decision, evidence: form.get("evidence") ?? "" } } }),
  );
  const unsupported = claims.filter((c) => !c.supported || !c.quote).map((c) => c.text);
  return (
    <form className="thread" onSubmit={submit(decide.mutate)}>
      <p>
        <strong>내 기록에서 근거를 찾지 못했습니다.</strong>
        {unsupported.length > 0 && ` 확인되지 않은 주장: ${unsupported.join(", ")}`}
      </p>
      <fieldset>
        <legend>이 문장을 어떻게 할까요?</legend>
        <div className="choices">
          {Object.entries(DECISIONS).map(([value, label]) => (
            <label key={value}>
              <input
                type="radio"
                name="decision"
                value={value}
                checked={decision === value}
                onChange={() => setDecision(value)}
                required
              />
              <span>{label}</span>
            </label>
          ))}
        </div>
      </fieldset>
      {decision === "evidence" && (
        <Field label="근거" hint="이 문장이 사실임을 보여 주는 내용" name="evidence" rows={2} maxLength={2000} required />
      )}
      <button type="submit" disabled={decide.isPending}>
        처리 저장
      </button>
      <Failed error={decide.error} />
    </form>
  );
}

function Length({ cover, content }: { cover: CoverLetter; content: string }) {
  const { charLimit: limit, charLimitUnit } = cover;
  const count = charCount(content);
  const unit = UNITS[charLimitUnit];
  const over = count[charLimitUnit] - limit;
  const missing = missingChars(content, limit, charLimitUnit);
  const others = (["with_spaces", "without_spaces"] as const).filter((u) => u !== charLimitUnit);
  return (
    <section>
      <h2>글자 수</h2>
      <p className="count">
        <b>{count[charLimitUnit]}</b> / {limit}
        {unit.suffix} {charLimitUnit !== "bytes" && <small>{unit.label}</small>}
      </p>
      <meter className={over > 0 ? "is-over" : undefined} max={limit} value={count[charLimitUnit]} aria-label="글자 수" />
      <p>{others.map((u) => `${UNITS[u].label} ${count[u]}자`).join(", ")}</p>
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
    </section>
  );
}

function UnusedKeywords({ path }: { path: string }) {
  const unused = useApi<Unused[]>(`${path}/unused`).data ?? [];
  if (unused.length === 0) return null;
  return (
    <section>
      <h2>답변에 안 쓴 역량</h2>
      <p>공고가 찾는 역량이고 내 경험에도 있지만, 답변에는 나오지 않습니다.</p>
      <dl className="unused">
        {unused.map((u) => (
          <div key={u.name}>
            <dt>{u.name}</dt>
            {u.experiences.map((e) => (
              <dd key={e.id}>
                <Link to={`/experiences/${e.id}`}>{e.title}</Link>
              </dd>
            ))}
          </div>
        ))}
      </dl>
    </section>
  );
}
