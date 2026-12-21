import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUserId } from "@/auth";
import { getExperience } from "@/db/experiences";
import { listStories } from "@/db/stories";
import { deleteAction, tagsAction, updateAction } from "../actions";
import ExperienceFields from "../experience-fields";

export const instant = false;

export default async function ExperiencePage(props: PageProps<"/experiences/[id]">) {
  const userId = await requireUserId();
  const { id } = await props.params;
  const exp = await getExperience(userId, id);
  if (!exp) notFound();
  const storyRows = await listStories(userId, id);

  const drafts = new Set(exp.provenance.filter((p) => !p.confirmedAt).map((p) => p.field));
  return (
    <main>
      <h1>{exp.title}</h1>
      <form action={updateAction.bind(null, id)}>
        <ExperienceFields values={exp} drafts={drafts} />
        <button type="submit">저장</button>
      </form>
      <h2>스토리</h2>
      <ul>
        {storyRows.map((s) => (
          <li key={s.id}>
            <Link href={`/stories/${s.id}`}>{s.angle}</Link>
            {!s.actions && " (초안: 내가 한 일 없음)"}
          </li>
        ))}
      </ul>
      <Link href={`/experiences/${id}/stories/new`}>새 스토리</Link>
      <h2>키워드</h2>
      <form action={tagsAction.bind(null, id)}>
        <ul>
          {exp.tags.map((t) => (
            <li key={t.name}>
              {t.name} ({t.kind === "tech" ? "기술" : "자유"}
              {t.model && ", AI"}){" "}
              <label>
                <input type="checkbox" name="important" value={t.name} defaultChecked={t.important} /> 중요
              </label>{" "}
              <label>
                <input type="checkbox" name="remove" value={t.name} /> 삭제
              </label>
            </li>
          ))}
        </ul>
        <label>
          추가(쉼표로 구분) <input name="add" />
        </label>
        <button type="submit" className="secondary">키워드 저장</button>
      </form>
      <form action={deleteAction.bind(null, id)}>
        <button type="submit" className="danger">삭제</button>
      </form>
      <Link href="/experiences">목록</Link>
    </main>
  );
}
