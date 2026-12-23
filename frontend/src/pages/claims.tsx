import { useState } from "react";
import { Link } from "react-router";
import { type Claim, api, useAction, useApi } from "../api";
import { Failed, Loaded, submit } from "../ui";

const choices = [
  ["correct", "맞는 수치"],
  ["exact_value", "정확한 값 입력"],
  ["narrative_only", "서사로만 사용"],
  ["unknown", "모름"],
] as const;

export function ClaimsPage() {
  const save = useAction((body: { id: string; status: FormDataEntryValue; exactValue: FormDataEntryValue | null }[]) =>
    api("/api/claims", "PUT", body),
  );
  return (
    <Loaded query={useApi<Claim[]>("/api/claims")}>
      {(rows) => {
        const pending = rows.filter((c) => c.status === "unconfirmed").length;
        return (
          <main className="claims-page">
            <header className="claims-page-head">
              <div>
                <h1>수치 확인</h1>
                <p>원문에 같은 표기가 없는 수치를 확인하세요. 확인 전인 수치는 자기소개서 생성에 사용되지 않습니다.</p>
              </div>
              {rows.length > 0 && <span className="claims-count">{pending ? `${pending}개 확인 필요` : "모두 확인했어요"}</span>}
            </header>
            {rows.length === 0 ? (
              <section className="claims-empty">
                <span className="claims-empty-mark">✓</span>
                <h2>지금 확인할 수치가 없습니다</h2>
                <p>
                  AI 초안에 원문으로 확인되지 않은 수치가 생기면 이곳에서 검토할 수 있어요. 확인 전인 수치는 자소서에 반영되지
                  않습니다.
                </p>
                <Link to="/experiences">
                  경험 목록 보기 <span aria-hidden="true">↗</span>
                </Link>
              </section>
            ) : (
              <form
                className="claims-review-form"
                onSubmit={submit((form) =>
                  save.mutate(
                    rows.flatMap(({ id }) => {
                      const status = form.get(`s:${id}`);
                      return status ? [{ id, status, exactValue: form.get(`v:${id}`) }] : [];
                    }),
                  ),
                )}
              >
                <div className="claims-review-list">
                  {rows.map((c) => (
                    <ClaimCard key={c.id} claim={c} />
                  ))}
                </div>
                <Failed error={save.error} />
                <footer className="claims-review-footer">
                  <span role="status">{save.isSuccess ? "저장했습니다." : "저장하지 않은 선택은 적용되지 않습니다."}</span>
                  <button type="submit" disabled={save.isPending}>
                    검토 결과 저장
                  </button>
                </footer>
              </form>
            )}
          </main>
        );
      }}
    </Loaded>
  );
}

function ClaimCard({ claim: c }: { claim: Claim }) {
  const [decision, setDecision] = useState(c.status);
  return (
    <article className="claim-review-card">
      <header className="claim-review-head">
        <div>
          <span className="claim-review-label">검토할 경험</span>
          <h2>{c.experienceTitle}</h2>
        </div>
        <span className="claim-review-status">{c.status === "unconfirmed" ? "확인 필요" : "검토 내용 있음"}</span>
      </header>
      <div className="claim-review-value">
        <span>확인할 수치</span>
        <strong>{c.claim}</strong>
      </div>
      <blockquote>{c.sentence ? <>&ldquo;{c.sentence}&rdquo;</> : "경험 글에는 이제 없는 수치입니다. 스토리에 남아 있을 수 있습니다."}</blockquote>
      <fieldset>
        <legend>이 수치를 어떻게 사용할까요?</legend>
        <div className="claim-review-choices">
          {choices.map(([value, label]) => (
            <label className="claim-review-choice" key={value}>
              <input
                type="radio"
                name={`s:${c.id}`}
                value={value}
                checked={decision === value}
                onChange={() => setDecision(value)}
              />
              <span>{label}</span>
            </label>
          ))}
        </div>
      </fieldset>
      {decision === "exact_value" && (
        <label className="claim-review-exact">
          원문에 맞는 정확한 값. 저장하면 경험과 스토리에 있는 이 수치도 바뀝니다.
          <input
            name={`v:${c.id}`}
            defaultValue={c.exactValue ?? ""}
            placeholder="예: 76% 또는 1.8초 → 420ms"
            maxLength={100}
            pattern=".*\S.*"
            required
          />
        </label>
      )}
    </article>
  );
}
