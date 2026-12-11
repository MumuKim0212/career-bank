import { and, asc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { experiences, numericClaims } from "@/db/schema";

export type ClaimStatus = (typeof numericClaims.$inferSelect)["status"];
export type ClaimUpdate = { id: string; status: ClaimStatus; exactValue: string | null };

const owned = (userId: string) => db.select({ id: experiences.id }).from(experiences).where(eq(experiences.userId, userId));

export function listClaims(userId: string) {
  return db
    .select({ claim: numericClaims, experience: experiences })
    .from(numericClaims)
    .innerJoin(experiences, eq(numericClaims.experienceId, experiences.id))
    .where(eq(experiences.userId, userId))
    .orderBy(asc(experiences.title), asc(numericClaims.field));
}

export async function updateClaims(userId: string, updates: ClaimUpdate[]) {
  if (updates.length === 0) return;
  const [first, ...rest] = updates.map((u) =>
    db
      .update(numericClaims)
      .set({ status: u.status, exactValue: u.exactValue, updatedAt: new Date() })
      .where(and(eq(numericClaims.id, u.id), inArray(numericClaims.experienceId, owned(userId)))),
  );
  await db.batch([first, ...rest]);
}
