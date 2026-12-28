import { Link, useNavigate, useParams } from "react-router";
import { type Experience, type ExperienceField, type Story, api, useAction, useApi } from "../api";
import { Failed, Field, Icon, Loaded, PageHead, submit } from "../ui";

const FIELDS = ["title", "organization", "project", "startMonth", "endMonth", "role", "situation", "actions", "results"] as const;
const read = (form: FormData) => ({ ...Object.fromEntries(FIELDS.map((f) => [f, form.get(f)])), confirm: form.getAll("confirm") });

export function NewExperiencePage() {
  const navigate = useNavigate();
  const create = useAction(
    (form: FormData) => api<Experience>("/api/experiences", "POST", read(form)),
    (exp) => navigate(`/experiences/${exp.id}`),
  );
  return (
    <main>
      <PageHead title="새 경험" back={["/experiences", "경험 목록"]}>
        제목만 있어도 저장할 수 있습니다. 나머지는 나중에 채워도 됩니다.
      </PageHead>
      <form className="narrow" onSubmit={submit(create.mutate)}>
        <ExperienceFields />
        <div className="form-actions">
          <button type="submit" disabled={create.isPending}>
            저장
          </button>
        </div>
        <Failed error={create.error} />
      </form>
    </main>
  );
}

export function ExperiencePage() {
  const { id } = useParams();
  return <Loaded query={useApi<Experience>(`/api/experiences/${id}`)}>{(exp) => <Detail key={exp.id} exp={exp} />}</Loaded>;
}

function Detail({ exp }: { exp: Experience }) {
  const navigate = useNavigate();
  const path = `/api/experiences/${exp.id}`;
  const save = useAction((form: FormData) => api(path, "PUT", read(form)));
  const remove = useAction(
    () => api(path, "DELETE"),
    () => navigate("/experiences"),
  );
  const drafts = new Set(exp.provenance.filter((p) => !p.confirmedAt).map((p) => p.field));

  return (
    <main>
      <PageHead title={exp.title} back={[`/experiences?id=${exp.id}`, "경험 목록"]}>
        {drafts.size > 0 ? `AI 초안 ${drafts.size}칸을 확인하거나 고쳐 주세요.` : "직접 한 일이 드러나게 적을수록 자소서에 쓰기 좋습니다."}
      </PageHead>
      <div className="two-col">
        {/* The key resets the fields to what the server stored after each save. */}
        <form key={exp.updatedAt} onSubmit={submit(save.mutate)}>
          <ExperienceFields values={exp} drafts={drafts} />
          <div className="form-actions">
            <button type="submit" disabled={save.isPending}>
              저장
            </button>
            {save.isSuccess && <span role="status">저장했습니다.</span>}
          </div>
          <Failed error={save.error} />
        </form>
        <aside className="side">
          <Stories experienceId={exp.id} />
          <Tags exp={exp} />
        </aside>
      </div>
      <form className="danger-zone" onSubmit={submit(() => remove.mutate())}>
        <label>
          <input type="checkbox" required /> 스토리와 키워드도 함께 지워지고 되돌릴 수 없는 것을 확인했습니다
        </label>
        <button type="submit" className="danger" disabled={remove.isPending}>
          경험 삭제
        </button>
      </form>
      <Failed error={remove.error} />
    </main>
  );
}

function ExperienceFields({ values, drafts = new Set() }: { values?: Experience; drafts?: Set<ExperienceField> }) {
  const field = (f: ExperienceField, label: string, extra: { rows?: number; type?: string; hint?: string; required?: boolean } = {}) => (
    <div>
      <Field
        label={
          <>
            {label}
            {drafts.has(f) && <span className="draft-badge">AI 초안</span>}
          </>
        }
        name={f}
        defaultValue={values?.[f] ?? ""}
        {...(extra as { rows: number })}
        {...(extra.type === "month" && { pattern: "\\d{4}-\\d{2}", placeholder: "2024-03" })}
      />
      {drafts.has(f) && (
        <label className="draft-confirm">
          <input type="checkbox" name="confirm" value={f} /> 이 초안 확인
        </label>
      )}
    </div>
  );
  return (
    <>
      <h2>기본 정보</h2>
      {field("title", "제목", { required: true })}
      <div className="field-row">
        {field("organization", "소속")}
        {field("project", "프로젝트")}
        {field("startMonth", "시작", { type: "month" })}
        {field("endMonth", "종료", { type: "month" })}
      </div>
      <h2>한 일</h2>
      {field("role", "역할")}
      {field("situation", "문제·배경", { rows: 4 })}
      {field("actions", "내가 한 일", { rows: 6, hint: "팀이 한 일과 구분해서 적어 주세요." })}
      {field("results", "결과", { rows: 4 })}
    </>
  );
}

function Stories({ experienceId }: { experienceId: string }) {
  const stories = useApi<Story[]>(`/api/experiences/${experienceId}/stories`).data;
  return (
    <section>
      <h2>스토리</h2>
      {stories?.length === 0 && <p>같은 경험을 문제 해결, 협업처럼 다른 방향으로 정리해 둘 수 있습니다.</p>}
      <ul className="links">
        {stories?.map((s) => (
          <li key={s.id}>
            <Link to={`/stories/${s.id}`}>{s.angle}</Link>
            {!s.actions && <small>초안: 내가 한 일 없음</small>}
          </li>
        ))}
      </ul>
      <Link className="button secondary" to={`/experiences/${experienceId}/stories/new`}>
        <Icon name="plus" />새 스토리
      </Link>
    </section>
  );
}

function Tags({ exp }: { exp: Experience }) {
  const save = useAction((form: FormData) =>
    api(`/api/experiences/${exp.id}/tags`, "PUT", {
      important: form.getAll("important"),
      remove: form.getAll("remove"),
      add: form.get("add"),
    }),
  );
  return (
    <form key={JSON.stringify(exp.tags)} onSubmit={submit(save.mutate)}>
      <h2>키워드</h2>
      <ul className="keywords">
        {exp.tags.map((t) => (
          <li key={t.name}>
            <span>
              {t.name}
              <small>
                {t.kind === "tech" ? "기술" : "자유"}
                {t.model && ", AI"}
              </small>
            </span>
            <label>
              <input type="checkbox" name="important" value={t.name} defaultChecked={t.important} /> 중요
            </label>
            <label>
              <input type="checkbox" name="remove" value={t.name} /> 삭제
            </label>
          </li>
        ))}
      </ul>
      <Field label="추가" hint="쉼표로 구분" name="add" maxLength={1000} />
      <div className="form-actions">
        <button type="submit" className="secondary" disabled={save.isPending}>
          키워드 저장
        </button>
        {save.isSuccess && <span role="status">저장했습니다.</span>}
      </div>
      <Failed error={save.error} />
    </form>
  );
}
