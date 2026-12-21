import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { coverLetters, sources } from "@/db/schema";

const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e)).slice(0, 500);

const save = (kind: "source" | "cover", userId: string, id: string, lastError: string | null) =>
  kind === "source"
    ? db.update(sources).set({ lastError }).where(and(eq(sources.id, id), eq(sources.userId, userId)))
    : db.update(coverLetters).set({ lastError }).where(and(eq(coverLetters.id, id), eq(coverLetters.userId, userId)));

// Keeps the last LLM failure on the row so it can be found without server logs; the next success clears it.
export async function trackError(kind: "source" | "cover", userId: string, id: string, run: Promise<unknown>) {
  await run.then(
    () => save(kind, userId, id, null),
    (e) => {
      console.error(`${kind} failed`, id, e);
      return save(kind, userId, id, errorText(e));
    },
  );
}
