import { useState } from "react";
import { Link } from "react-router";
import { type Claim, api, useAction, useApi } from "../api";
import { Failed, Field, Loaded, Mark, Marked, PageHead, submit } from "../ui";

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
          <main>
            <PageHead title="수치 확인">
              원문에 같은 표기가 없는 수치를 확인하세요. 확인 전인 수치는 자기소개서 생성에 사용되지 않습니다.
            </PageHead>
            {rows.length === 0 ? (
              <div className="empty">
                <h2>지금 확인할 수치가 없습니다.</h2>
                <p>AI 초안에 원문으로 확인되지 않은 수치가 생기면 이곳에서 검토할 수 있습니다.</p>
                <div className="actions">
                  <Link className="button secondary" to="/experiences">
                    경험 목록 보기
                  </Link>
                </div>
              </div>
            ) : (
              <form
                className="claims"
                onSubmit={submit((form) =>
                  save.mutate(
                    rows.flatMap(({ id }) => {
                      const status = form.get(`s:${id}`);
                      return status ? [{ id, status, exactValue: form.get(`v:${id}`) }] : [];
                    }),
                  ),
                )}
              >
                <div className="review">
                  <header>
                    <h2>{pending ? `${pending}개 확인 필요` : "모두 확인했습니다"}</h2>
                  </header>
                  {rows.map((c) => (
                    <ClaimRow key={c.id} claim={c} />
                  ))}
                </div>
                <Failed error={save.error} />
                <footer className="claims-foot">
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

function ClaimRow({ claim: c }: { claim: Claim }) {
  const [decision, setDecision] = useState(c.status);
  const open = c.status === "unconfirmed";
  return (
    <article className={open ? "claim is-bad" : "claim"}>
      <Mark kind={open ? "bad" : "done"} label={open ? "확인 필요" : "검토함"} />
      <div>
        <blockquote>
          {c.sentence ? (
            <Marked text={c.sentence} numbers={[c.claim]} />
          ) : (
            "경험 글에는 이제 없는 수치입니다. 스토리에 남아 있을 수 있습니다."
          )}
        </blockquote>
        <Link to={`/experiences/${c.experienceId}`}>{c.experienceTitle}</Link>
        <fieldset>
          <legend>{c.claim}, 이 수치를 어떻게 쓸까요?</legend>
          <div className="choices">
            {choices.map(([value, label]) => (
              <label key={value}>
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
          <Field
            label="원문에 맞는 정확한 값"
            hint="저장하면 경험과 스토리에 있는 이 수치도 바뀝니다."
            name={`v:${c.id}`}
            defaultValue={c.exactValue ?? ""}
            placeholder="예: 76% 또는 1.8초 → 420ms"
            maxLength={100}
            pattern=".*\S.*"
            required
          />
        )}
      </div>
    </article>
  );
}
