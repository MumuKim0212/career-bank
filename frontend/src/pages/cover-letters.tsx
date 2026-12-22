import { Link, useNavigate } from "react-router";
import { type CoverLetter, api, useAction, useApi } from "../api";
import { Failed, Field, PageHead, Steps, submit } from "../ui";

export const STEPS = ["문항 입력", "경험 선택", "초안 확인"];

export function CoverLettersPage() {
  const navigate = useNavigate();
  const past = useApi<CoverLetter[]>("/api/cover-letters").data;
  const start = useAction(
    (form: FormData) =>
      api<{ id: string }>("/api/cover-letters", "POST", {
        question: form.get("question"),
        charLimit: Number(form.get("charLimit")),
        posting: form.get("posting"),
      }),
    ({ id }) => navigate(`/cover-letters/${id}`),
  );
  return (
    <main>
      <PageHead title="자소서">문항에 맞는 경험을 추천받고, 고른 경험을 근거로 초안을 씁니다.</PageHead>
      <Steps labels={STEPS} current={0} />
      <div className="two-col">
        <form className="card" onSubmit={submit(start.mutate)}>
          <Field label="문항" name="question" rows={4} maxLength={2000} required />
          <Field label="글자수" hint="공백 포함, 100~5000자" name="charLimit" type="number" min={100} max={5000} defaultValue={1000} required />
          <Field
            label="채용 공고(선택)"
            hint="넣으면 요구 역량을 뽑아 경험 추천에 반영합니다."
            name="posting"
            rows={7}
            maxLength={20_000}
          />
          <div className="form-actions">
            <button type="submit" disabled={start.isPending}>
              경험 추천받기
            </button>
          </div>
          <Failed error={start.error} />
        </form>
        <section className="card">
          <h2>지난 문항</h2>
          {past?.length === 0 && <p>아직 작성한 문항이 없습니다.</p>}
          <ul className="plain-list">
            {past?.map((c) => (
              <li key={c.id}>
                <Link to={`/cover-letters/${c.id}`}>{c.question.length > 60 ? `${c.question.slice(0, 60)}…` : c.question}</Link>
                {(c.completedAt || !c.content) && <small>{c.completedAt ? "완성" : "작성 전"}</small>}
              </li>
            ))}
          </ul>
        </section>
      </div>
    </main>
  );
}
