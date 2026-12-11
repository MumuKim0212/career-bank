import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUserId } from "@/auth";
import { getExperience } from "@/db/experiences";
import { deleteAction, updateAction } from "../actions";
import ExperienceFields from "../experience-fields";

export const instant = false;

export default async function ExperiencePage(props: PageProps<"/experiences/[id]">) {
  const userId = await requireUserId();
  const { id } = await props.params;
  const exp = await getExperience(userId, id);
  if (!exp) notFound();

  const drafts = new Set(exp.provenance.filter((p) => !p.confirmedAt).map((p) => p.field));
  return (
    <main>
      <h1>{exp.title}</h1>
      <form action={updateAction.bind(null, id)}>
        <ExperienceFields values={exp} drafts={drafts} />
        <button type="submit">저장</button>
      </form>
      <form action={deleteAction.bind(null, id)}>
        <button type="submit">삭제</button>
      </form>
      <Link href="/experiences">목록</Link>
    </main>
  );
}
