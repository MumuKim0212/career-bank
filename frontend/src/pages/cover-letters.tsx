import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { type CoverLetter, type ExperienceItem, type Guide, api, useAction, useApi } from "../api";
import { type CharLimitUnit, UNITS } from "../count";
import { Failed, Field, PageHead, Steps, submit } from "../ui";

export const STEPS = ["문항 입력", "경험 선택", "초안 확인"];

export function CoverLettersPage() {
  const navigate = useNavigate();
  const again: CoverLetter | null = useLocation().state; // the letter whose question is written again
  const [unit, setUnit] = useState<CharLimitUnit>(again?.charLimitUnit ?? "with_spaces");
  const { min, max, suffix } = UNITS[unit];
  const past = useApi<CoverLetter[]>("/api/cover-letters").data;
  const guides = useApi<Guide[]>("/api/cover-letters/guides").data;
  const noExperience = useApi<ExperienceItem[]>("/api/experiences").data?.length === 0;
  const start = useAction(
    (form: FormData) =>
      api<{ id: string }>("/api/cover-letters", "POST", {
        question: form.get("question"),
        charLimit: Number(form.get("charLimit")),
        charLimitUnit: unit,
        posting: form.get("posting"),
      }),
    ({ id }) => navigate(`/cover-letters/${id}`),
  );
  return (
    <main>
      <PageHead title="자소서" action={<Steps labels={STEPS} current={0} />}>
        문항에 맞는 경험을 추천받고, 고른 경험을 근거로 초안을 씁니다.
      </PageHead>
      <div className="two-col">
        <form onSubmit={submit(start.mutate)}>
          {noExperience && (
            <p className="notice">
              저장된 경험이 없습니다. <Link to="/import">경력을 가져오거나</Link> <Link to="/experiences/new">경험을 추가한</Link> 뒤
              시작해 주세요.
            </p>
          )}
          <Field label="문항" name="question" defaultValue={again?.question} rows={4} maxLength={2000} required />
          {guides && (
            <div className="folds">
              <b>문항 유형별 작성 요령</b>
              {guides.map((g) => (
                <details key={g.type} name="guide">
                  <summary>{g.type}</summary>
                  <dl>
                    <dt>묻는 것</dt>
                    <dd>{g.asks}</dd>
                    <dt>흐름</dt>
                    <dd>{g.flow}</dd>
                    <dt>요령</dt>
                    <dd>{g.tip}</dd>
                    <dt>피할 것</dt>
                    <dd>{g.avoid}</dd>
                  </dl>
                </details>
              ))}
            </div>
          )}
          <div className="field-row">
            <Field
              label="글자수"
              hint={`${min}~${max}${suffix}`}
              name="charLimit"
              type="number"
              min={min}
              max={max}
              defaultValue={again?.charLimit ?? 1000}
              required
            />
            <label className="field">
              세는 기준
              <small>바이트는 한글 2, 영문 1</small>
              <select value={unit} onChange={(e) => setUnit(e.target.value as CharLimitUnit)}>
                {Object.entries(UNITS).map(([value, { label }]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <Field
            label="채용 공고(선택)"
            hint="넣으면 요구 역량을 뽑아 경험 추천에 반영합니다."
            name="posting"
            defaultValue={again?.posting ?? ""}
            rows={7}
            maxLength={20_000}
          />
          <div className="form-actions">
            <button type="submit" disabled={start.isPending || noExperience}>
              경험 추천받기
            </button>
          </div>
          <Failed error={start.error} />
        </form>
        <aside className="side">
          <section>
            <h2>지난 문항</h2>
            {past?.length === 0 && <p>아직 작성한 문항이 없습니다.</p>}
            <ul className="links">
              {past?.map((c) => (
                <li key={c.id}>
                  <Link className="clamp" to={`/cover-letters/${c.id}`}>
                    {c.question}
                  </Link>
                  {(c.completedAt || !c.content) && <small>{c.completedAt ? "완성" : "작성 전"}</small>}
                </li>
              ))}
            </ul>
          </section>
        </aside>
      </div>
    </main>
  );
}
