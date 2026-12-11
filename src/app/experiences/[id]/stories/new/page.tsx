import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUserId } from "@/auth";
import { getExperience } from "@/db/experiences";
import { createStoryAction } from "@/app/stories/actions";
import StoryFields from "@/app/stories/story-fields";

export const instant = false;

export default async function NewStoryPage(props: PageProps<"/experiences/[id]/stories/new">) {
  const userId = await requireUserId();
  const { id } = await props.params;
  const exp = await getExperience(userId, id);
  if (!exp) notFound();
  return (
    <main>
      <h1>새 스토리: {exp.title}</h1>
      <p>경험의 내용으로 채워 두었습니다. 어필 방향에 맞게 고쳐 주세요.</p>
      <form action={createStoryAction.bind(null, id)}>
        <StoryFields values={{ situation: exp.situation, actions: exp.actions, results: exp.results }} />
        <button type="submit">저장</button>
      </form>
      <Link href={`/experiences/${id}`}>경험으로</Link>
    </main>
  );
}
