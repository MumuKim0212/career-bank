import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUserId } from "@/auth";
import { getStory } from "@/db/stories";
import { deleteStoryAction, updateStoryAction } from "../actions";
import StoryFields from "../story-fields";

export const instant = false;

export default async function StoryPage(props: PageProps<"/stories/[id]">) {
  const userId = await requireUserId();
  const { id } = await props.params;
  const story = await getStory(userId, id);
  if (!story) notFound();
  return (
    <main>
      <h1>
        스토리: {story.angle}
        {!story.actions && " (초안)"}
      </h1>
      <form action={updateStoryAction.bind(null, id)}>
        <StoryFields values={story} />
        <button type="submit">저장</button>
      </form>
      <form action={deleteStoryAction.bind(null, id)}>
        <button type="submit" className="danger">삭제</button>
      </form>
      <Link href={`/experiences/${story.experienceId}`}>경험으로</Link>
    </main>
  );
}
