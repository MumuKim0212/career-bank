import Link from "next/link";
import { and, eq, inArray } from "drizzle-orm";
import { notFound } from "next/navigation";
import { requireUserId } from "@/auth";
import { db } from "@/db";
import { experiences, sources } from "@/db/schema";
import { getIngestState } from "@/llm/ingest/graph";
import { answerAction, retryAction } from "../actions";

export const instant = false;
export const maxDuration = 60;

export default async function ImportStatusPage(props: PageProps<"/import/[id]">) {
  const userId = await requireUserId();
  const { id } = await props.params;
  const [source] = await db.select({ id: sources.id }).from(sources).where(and(eq(sources.id, id), eq(sources.userId, userId)));
  if (!source) notFound();

  const state = await getIngestState(userId, id);

  if (state.questions) {
    return (
      <main>
        <h1>몇 가지만 더 알려 주세요</h1>
        <p>모르거나 없으면 비워 두세요. 빈 칸은 그대로 둡니다.</p>
        <form action={answerAction.bind(null, id)}>
          {state.questions.map((q) => (
            <p key={q.key}>
              <label>
                {q.text}
                <br />
                {q.field === "startMonth" ? (
                  <input type="month" name={`q:${q.key}`} />
                ) : (
                  <textarea name={`q:${q.key}`} rows={3} cols={60} />
                )}
              </label>
            </p>
          ))}
          <button type="submit">저장</button>
        </form>
      </main>
    );
  }

  if (!state.experienceIds) {
    return (
      <main>
        <h1>경험으로 나누지 못했습니다</h1>
        <p>서비스가 작동하지 않습니다. 잠시 후 다시 시도해 주세요. 원문은 저장되어 있습니다.</p>
        <form action={retryAction.bind(null, id)}>
          <button type="submit">다시 시도</button>
        </form>
        <Link href="/experiences">경험 목록</Link>
      </main>
    );
  }

  const saved = state.experienceIds.length
    ? await db
        .select({ id: experiences.id, title: experiences.title })
        .from(experiences)
        .where(and(eq(experiences.userId, userId), inArray(experiences.id, state.experienceIds)))
    : [];

  return (
    <main>
      <h1>가져오기 완료</h1>
      {saved.length === 0 ? (
        <p>추출된 경험이 없습니다.</p>
      ) : (
        <>
          <p>AI가 만든 칸은 초안입니다. 각 경험에서 확인하거나 고쳐 주세요.</p>
          <ul>
            {saved.map((e) => (
              <li key={e.id}>
                <Link href={`/experiences/${e.id}`}>{e.title}</Link>
              </li>
            ))}
          </ul>
        </>
      )}
      <Link href="/experiences">경험 목록</Link>
    </main>
  );
}
