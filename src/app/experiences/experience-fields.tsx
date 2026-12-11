import type { ExperienceField } from "@/db/schema";

const LABELS: Record<ExperienceField, string> = {
  title: "제목",
  organization: "소속",
  project: "프로젝트",
  startMonth: "시작",
  endMonth: "종료",
  role: "역할",
  situation: "문제·배경",
  actions: "내가 한 일",
  results: "결과",
};

type Props = {
  values?: Partial<Record<ExperienceField, string | null>>;
  // Unconfirmed AI draft fields get a confirm checkbox.
  drafts?: Set<ExperienceField>;
};

export default function ExperienceFields({ values = {}, drafts = new Set() }: Props) {
  return (
    <>
      {(Object.keys(LABELS) as ExperienceField[]).map((f) => (
        <p key={f}>
          <label>
            {LABELS[f]}
            {drafts.has(f) && " (AI 초안)"}
            <br />
            {f === "situation" || f === "actions" || f === "results" ? (
              <textarea name={f} defaultValue={values[f] ?? ""} rows={5} cols={60} />
            ) : (
              <input
                name={f}
                type={f === "startMonth" || f === "endMonth" ? "month" : "text"}
                defaultValue={values[f] ?? ""}
                required={f === "title"}
              />
            )}
          </label>
          {drafts.has(f) && (
            <label>
              <input type="checkbox" name="confirm" value={f} /> 이 초안 확인
            </label>
          )}
        </p>
      ))}
    </>
  );
}
