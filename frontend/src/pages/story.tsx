import { useNavigate, useParams } from "react-router";
import { type Experience, type Story, type StoryFields, api, useAction, useApi } from "../api";
import { Failed, Field, Loaded, PageHead, submit } from "../ui";

const read = (form: FormData) => Object.fromEntries(form);

export function NewStoryPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const create = useAction(
    (form: FormData) => api<Story>(`/api/experiences/${id}/stories`, "POST", read(form)),
    (story) => navigate(`/stories/${story.id}`),
  );
  return (
    <Loaded query={useApi<Experience>(`/api/experiences/${id}`)}>
      {(exp) => (
        <main>
          <PageHead title="새 스토리" back={[`/experiences/${id}`, exp.title]}>
            경험의 내용으로 채워 두었습니다. 어필 방향에 맞게 고쳐 주세요.
          </PageHead>
          <form className="card narrow" onSubmit={submit(create.mutate)}>
            <Fields values={{ situation: exp.situation, actions: exp.actions, results: exp.results }} />
            <div className="form-actions">
              <button type="submit" disabled={create.isPending}>
                저장
              </button>
            </div>
            <Failed error={create.error} />
          </form>
        </main>
      )}
    </Loaded>
  );
}

export function StoryPage() {
  const { id } = useParams();
  return <Loaded query={useApi<Story>(`/api/stories/${id}`)}>{(story) => <Detail key={story.id} story={story} />}</Loaded>;
}

function Detail({ story }: { story: Story }) {
  const navigate = useNavigate();
  const path = `/api/stories/${story.id}`;
  const save = useAction((form: FormData) => api(path, "PUT", read(form)));
  const remove = useAction(
    () => api(path, "DELETE"),
    () => navigate(`/experiences/${story.experienceId}`),
  );
  return (
    <main>
      <PageHead title={story.angle} back={[`/experiences/${story.experienceId}`, "경험으로"]}>
        {story.actions ? "자소서 추천과 작성에 쓰는 스토리입니다." : "초안입니다. 내가 한 일을 적으면 자소서 추천과 작성에 씁니다."}
      </PageHead>
      <form className="card narrow" key={story.updatedAt} onSubmit={submit(save.mutate)}>
        <Fields values={story} />
        <div className="form-actions">
          <button type="submit" disabled={save.isPending}>
            저장
          </button>
          {save.isSuccess && <span role="status">저장했습니다.</span>}
        </div>
        <Failed error={save.error} />
      </form>
      <div className="danger-zone narrow">
        <span>스토리만 지워지고 경험은 남습니다. 되돌릴 수 없습니다.</span>
        <button type="button" className="danger" disabled={remove.isPending} onClick={() => remove.mutate()}>
          스토리 삭제
        </button>
      </div>
      <Failed error={remove.error} />
    </main>
  );
}

function Fields({ values }: { values: Partial<StoryFields> }) {
  return (
    <>
      <Field label="어필 방향" hint="예: 문제 해결, 협업" name="angle" defaultValue={values.angle ?? ""} pattern=".*\S.*" required />
      <Field label="문제·배경" name="situation" defaultValue={values.situation ?? ""} rows={4} />
      <Field
        label="내가 한 일"
        hint="비어 있으면 초안이며 자소서 추천·변환에 쓰지 않습니다."
        name="actions"
        defaultValue={values.actions ?? ""}
        rows={6}
      />
      <Field label="결과" name="results" defaultValue={values.results ?? ""} rows={4} />
      <Field
        label="잘 맞는 문항 유형"
        hint="예: 갈등 해결, 실패 경험, 리더십. 자소서 추천에 참고합니다."
        name="bestFor"
        defaultValue={values.bestFor ?? ""}
        rows={2}
      />
    </>
  );
}
