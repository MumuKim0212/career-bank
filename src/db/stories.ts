import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { experiences, stories } from "@/db/schema";

export type StoryInput = Pick<typeof stories.$inferInsert, "angle" | "situation" | "actions" | "results" | "bestFor">;

// Scoped by userId like experiences.
export function listStories(userId: string, experienceId: string) {
  return db
    .select()
    .from(stories)
    .where(and(eq(stories.userId, userId), eq(stories.experienceId, experienceId)))
    .orderBy(asc(stories.createdAt));
}

export async function getStory(userId: string, id: string) {
  const [row] = await db.select().from(stories).where(and(eq(stories.id, id), eq(stories.userId, userId)));
  return row ?? null;
}

// Returns null when the experience is not the user's.
export async function createStory(userId: string, experienceId: string, input: StoryInput) {
  const [exp] = await db.select({ id: experiences.id }).from(experiences).where(and(eq(experiences.id, experienceId), eq(experiences.userId, userId)));
  if (!exp) return null;
  const [row] = await db.insert(stories).values({ ...input, userId, experienceId }).returning({ id: stories.id });
  return row.id;
}

export async function updateStory(userId: string, id: string, input: StoryInput) {
  await db.update(stories).set({ ...input, updatedAt: new Date() }).where(and(eq(stories.id, id), eq(stories.userId, userId)));
}

export async function deleteStory(userId: string, id: string) {
  await db.delete(stories).where(and(eq(stories.id, id), eq(stories.userId, userId)));
}
