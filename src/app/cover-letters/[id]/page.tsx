import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUserId } from "@/auth";
import { getCoverLetter } from "@/db/cover-letters";
import { charCount, missingChars } from "@/lib/cover-letter";
import { getCoverPending } from "@/llm/cover-letter/graph";
import { answerCoverAction, chooseAction, completeAction, decideAction, retryCoverAction } from "../actions";

export const instant = false;

const DECISION_LABELS = { delete: "삭제", evidence: "근거 추가", keep: "유지" } as const;
export const maxDuration = 60;

export default async function CoverLetterPage(props: PageProps<"/cover-letters/[id]">) {
  const userId = await requireUserId();
  const { id } = await props.params;
  const cover = await getCoverLetter(userId, id);
  if (!cover) notFound();

  const header = (
    <div className="real-cover-head">
      <span>APPLICATION · {cover.charLimit}자</span>
      <h1>자소서 답변</h1>
      <p>{cover.question}</p>
    </div>
  );

  if (cover.content) {
    const count = charCount(cover.content);
    const missing = missingChars(cover.content, cover.charLimit);
    const flagged = (cover.verification ?? []).map((v, i) => ({ v, i })).filter(({ v }) => !v.grounded);
    return (
      <main className="real-cover-page">
        {header}
        {cover.content.split("\n").map((line, i) => (
          <p key={i}>{line}</p>
        ))}
        <p>
          공백 포함 {count.withSpaces} / {cover.charLimit}자 · 공백 제외 {count.withoutSpaces}자
        </p>
        {missing > 0 && (
          <p>
            {missing}자 부족합니다. 근거가 없는 내용은 채우지 않았습니다. <Link href="/cover-letters">경험을 더 선택해 다시 만들거나</Link>{" "}
            <Link href="/experiences">경험에 내용을 보충해</Link> 주세요.
          </p>
        )}
        {flagged.length > 0 && (
          <>
            <h2>근거를 찾지 못한 문장</h2>
            <p>경력 DB에서 근거 인용을 찾지 못한 문장입니다. 문장마다 처리 방법을 골라 주세요.</p>
            <form action={decideAction.bind(null, id)}>
              {flagged.map(({ v, i }) => (
                <fieldset key={i}>
                  <legend>{v.text}</legend>
                  {v.claims.filter((c) => !c.supported || !c.quote).length > 0 && (
                    <p>확인되지 않은 주장: {v.claims.filter((c) => !c.supported || !c.quote).map((c) => c.text).join(", ")}</p>
                  )}
                  {v.decision ? (
                    <p>
                      처리: {DECISION_LABELS[v.decision]}
                      {v.evidence && ` — ${v.evidence}`}
                    </p>
                  ) : (
                    <>
                      {(Object.keys(DECISION_LABELS) as (keyof typeof DECISION_LABELS)[]).map((d) => (
                        <label key={d}>
                          <input type="radio" name={`d:${i}`} value={d} /> {DECISION_LABELS[d]}
                        </label>
                      ))}
                      <br />
                      <label>
                        근거(근거 추가를 고른 경우)
                        <br />
                        <textarea name={`e:${i}`} rows={2} cols={60} maxLength={2000} />
                      </label>
                    </>
                  )}
                </fieldset>
              ))}
              {flagged.some(({ v }) => !v.decision) && <button type="submit">처리 저장</button>}
            </form>
          </>
        )}
        <form action={completeAction.bind(null, id, !cover.completedAt)}>
          {cover.completedAt && <p>실제 지원에 쓸 문항으로 완성 표시했습니다.</p>}
          <button type="submit">{cover.completedAt ? "완성 표시 취소" : "이 문항 완성(실제 지원에 사용)"}</button>
        </form>
        <Link href="/cover-letters">자소서 목록</Link>
      </main>
    );
  }

  const pending = await getCoverPending(userId, id);
  if (pending && "questions" in pending) {
    return (
      <main className="real-cover-page">
        {header}
        <p>쓰기 전에 몇 가지만 묻습니다. 아는 것만 답하고, 모르면 비워 두세요. 답한 내용은 이 자소서의 근거로만 씁니다.</p>
        <form action={answerCoverAction.bind(null, id)}>
          {pending.questions.map((q, i) => (
            <p key={i}>
              <label>
                {q}
                <br />
                <textarea name={`a:${i}`} rows={3} cols={60} maxLength={2000} />
              </label>
            </p>
          ))}
          <button type="submit">답하고 쓰기</button> <button type="submit" name="skip" value="1" formNoValidate>건너뛰고 쓰기</button>
        </form>
      </main>
    );
  }
  const choice = pending;
  if (choice && choice.options.length === 0) {
    return (
      <main>
        {header}
        <p>쓸 수 있는 경험이 없습니다. 경험을 먼저 추가해 주세요. 내가 한 일이 빈 스토리는 쓰지 않습니다.</p>
        <Link href="/experiences">경험 목록</Link>
      </main>
    );
  }
  if (choice) {
    const picked = new Map(choice.picks.map((p) => [p.id, p]));
    const requirements = choice.requirements ?? [];
    const ordered = [...choice.options].sort((a, b) => Number(picked.has(b.id)) - Number(picked.has(a.id)));
    return (
      <main className="real-cover-page">
        {header}
        <ol className="real-progress">
          <li>문항 입력</li>
          <li aria-current="step">경험 선택</li>
          <li>초안 확인</li>
        </ol>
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
              <div>
                <small>MY EXPERIENCE DB</small>
                <h2>내 경험</h2>
              </div>
              <span>추천 경험이 먼저 표시돼요</span>
            </div>
            <form action={chooseAction.bind(null, id)}>
              <div className="real-options">
                {ordered.map((o) => (
                  <label className="real-option" key={o.id}>
                    <input type="checkbox" name="pick" value={o.id} defaultChecked={picked.has(o.id)} />
                    <span>
                      <b>{o.label}</b>
                      {picked.has(o.id) && <small>추천 이유 · {picked.get(o.id)!.reason}</small>}
                      {!!picked.get(o.id)?.requirements?.length && (
                        <small>연결 역량 · {picked.get(o.id)!.requirements!.join(" · ")}</small>
                      )}
                    </span>
                  </label>
                ))}
              </div>
              <button className="real-continue" type="submit">
                선택한 경험으로 계속 <span>→</span>
              </button>
            </form>
          </section>
          <aside className="real-selected">
            <h2>추천 경험</h2>
            <b className="real-count">{picked.size}</b>
            <span>개 경험을 추천했어요</span>
            {ordered
              .filter((o) => picked.has(o.id))
              .map((o) => (
                <p key={o.id}>{o.label}</p>
              ))}
            <div>AI 초안은 경력 DB의 원문과 함께 검토할 수 있습니다.</div>
          </aside>
        </div>
      </main>
    );
  }

  return (
    <main className="real-cover-page">
      {header}
      <p>처리하지 못했습니다. 다시 시도해 주세요.</p>
      <form action={retryCoverAction.bind(null, id)}>
        <button type="submit">다시 시도</button>
      </form>
      <Link href="/cover-letters">자소서 목록</Link>
    </main>
  );
}
