import { type ChangeEvent, Fragment, useState } from "react";
import { useNavigate } from "react-router";
import { type ExperienceField, api, useAction } from "../api";
import { LABELS, parseMarkdown, problems } from "../markdown";
import { Failed, Field, PageHead } from "../ui";

// The page reads the file itself: no LLM, so no consent is needed. Nothing is saved before the user has seen the result.
export function MarkdownImportPage() {
  const navigate = useNavigate();
  const [file, setFile] = useState<ReturnType<typeof parseMarkdown>>();
  const items = file?.items ?? [];
  const errors = problems(items);
  const save = useAction(
    () => api("/api/experiences/bulk", "POST", { experiences: items }),
    () => navigate("/experiences"),
  );
  const read = async (e: ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.files?.[0];
    setFile(picked && parseMarkdown(await picked.text()));
  };
  return (
    <main>
      <PageHead title="마크다운 가져오기" back={["/experiences", "경험 목록"]}>
        제목마다 경험 1건으로 저장합니다. AI를 쓰지 않고, 적힌 내용을 그대로 옮깁니다.
      </PageHead>
      <div className="narrow">
        <div className="card">
          <Field
            label="마크다운 파일"
            hint="경험은 '## 제목', 칸은 '### 결과'처럼 적습니다. 칸 이름이 없는 글은 문제·배경에 들어갑니다."
            type="file"
            accept=".md,.txt"
            onChange={read}
          />
          <p>칸 이름: {Object.values(LABELS).join(", ")}</p>
        </div>
        {file && items.length === 0 && (
          <p className="failed" role="alert">
            '## '로 시작하는 제목이 없어 경험을 나누지 못했습니다.
          </p>
        )}
        {items.length > 0 && (
          <section className="card">
            <h2>경험 {items.length}건</h2>
            <p>모두 새 경험으로 추가합니다. 이미 있는 경험과 겹쳐도 합치지 않습니다.</p>
            {file?.skipped && <p className="notice">첫 제목 앞의 글은 가져오지 않습니다: {file.skipped.slice(0, 100)}</p>}
            <div className="guides preview">
              {items.map((e, i) => (
                <details key={i}>
                  <summary>{e.title || "(제목 없음)"}</summary>
                  <dl>
                    {Object.entries(LABELS).map(([f, label]) => {
                      const value = e[f as ExperienceField];
                      return (
                        value && (
                          <Fragment key={f}>
                            <dt>{label}</dt>
                            <dd>{value}</dd>
                          </Fragment>
                        )
                      );
                    })}
                  </dl>
                </details>
              ))}
            </div>
            {errors.length > 0 && (
              <ul className="failed" role="alert">
                {errors.map((message) => (
                  <li key={message}>{message}</li>
                ))}
              </ul>
            )}
            <div className="form-actions">
              <button type="button" disabled={save.isPending || errors.length > 0} onClick={() => save.mutate()}>
                {items.length}건 저장
              </button>
            </div>
            <Failed error={save.error} />
          </section>
        )}
      </div>
    </main>
  );
}
