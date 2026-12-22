import { Link, useParams } from "react-router";
import { type ImportState, api, useAction, useApi } from "../api";
import { Failed, Field, Loaded, PageHead, Waiting, submit } from "../ui";

const LIST: [string, string] = ["/experiences", "경험 목록"];

export function ImportStatusPage() {
  const path = `/api/imports/${useParams().id}`;
  const query = useApi<ImportState>(path, (d) => d?.status === "running" && 2000);
  const answer = useAction((answers: Record<string, FormDataEntryValue>) => api(`${path}/answers`, "POST", { answers }));
  const retry = useAction(() => api(`${path}/retry`, "POST"));
  return (
    <Loaded query={query}>
      {({ status, questions, experiences }) => {
        if (status === "running")
          return (
            <main>
              <PageHead title="경력 가져오기" back={LIST} />
              <Waiting>경험으로 나누고 있습니다.</Waiting>
            </main>
          );
        if (status === "questions")
          return (
            <main>
              <PageHead title="몇 가지만 더 알려 주세요">모르거나 없으면 비워 두세요. 빈 칸은 그대로 둡니다.</PageHead>
              <form className="card narrow" onSubmit={submit((form) => answer.mutate(Object.fromEntries(form)))}>
                {questions.map((q) =>
                  q.field === "startMonth" ? (
                    <Field key={q.key} label={q.text} name={q.key} type="month" pattern="\d{4}-\d{2}" placeholder="2024-03" />
                  ) : (
                    <Field key={q.key} label={q.text} name={q.key} rows={3} />
                  ),
                )}
                <div className="form-actions">
                  <button type="submit" disabled={answer.isPending}>
                    저장
                  </button>
                </div>
                <Failed error={answer.error} />
              </form>
            </main>
          );
        if (status === "failed")
          return (
            <main>
              <PageHead title="경험으로 나누지 못했습니다" back={LIST}>
                서비스가 작동하지 않습니다. 잠시 후 다시 시도해 주세요. 원문은 저장되어 있습니다.
              </PageHead>
              <button type="button" disabled={retry.isPending} onClick={() => retry.mutate()}>
                다시 시도
              </button>
              <Failed error={retry.error} />
            </main>
          );
        return (
          <main>
            <PageHead title="가져오기 완료" back={LIST}>
              {experiences.length ? "AI가 만든 칸은 초안입니다. 각 경험에서 확인하거나 고쳐 주세요." : "추출된 경험이 없습니다."}
            </PageHead>
            {experiences.length > 0 && (
              <ul className="narrow">
                {experiences.map((e) => (
                  <li key={e.id}>
                    <Link to={`/experiences/${e.id}`}>{e.title}</Link>
                  </li>
                ))}
              </ul>
            )}
          </main>
        );
      }}
    </Loaded>
  );
}
