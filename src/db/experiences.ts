import { and, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { experiences, experienceTags, fieldProvenance, numericClaims, type ExperienceField } from "@/db/schema";
import type { Tag } from "@/lib/tech-dictionary";
import { planProvenance } from "@/lib/provenance";

export type ExperienceInput = Pick<typeof experiences.$inferInsert, ExperienceField>;

// Every query is scoped by userId: a user can only see and change their own rows.
export function listExperiences(userId: string) {
  return db
    .select({ id: experiences.id, title: experiences.title, organization: experiences.organization, project: experiences.project, startMonth: experiences.startMonth, endMonth: experiences.endMonth })
    .from(experiences)
    .where(eq(experiences.userId, userId))
    .orderBy(desc(experiences.startMonth), desc(experiences.createdAt));
}

// All tags of the user's experiences, for searching the experience list.
export function listExperienceTags(userId: string) {
  return db
    .select({ experienceId: experienceTags.experienceId, name: experienceTags.name })
    .from(experienceTags)
    .innerJoin(experiences, eq(experienceTags.experienceId, experiences.id))
    .where(eq(experiences.userId, userId))
    .orderBy(experienceTags.kind, experienceTags.name);
}

export async function getExperience(userId: string, id: string) {
  const [exp] = await db.select().from(experiences).where(and(eq(experiences.id, id), eq(experiences.userId, userId)));
  if (!exp) return null;
  const [provenance, tags] = await Promise.all([
    db.select().from(fieldProvenance).where(eq(fieldProvenance.experienceId, id)),
    db.select().from(experienceTags).where(eq(experienceTags.experienceId, id)).orderBy(experienceTags.kind, experienceTags.name),
  ]);
  return { ...exp, provenance, tags };
}

export async function createExperience(userId: string, input: ExperienceInput) {
  const [row] = await db.insert(experiences).values({ ...input, userId }).returning({ id: experiences.id });
  return row.id;
}

export async function updateExperience(userId: string, id: string, input: ExperienceInput, confirm: Set<ExperienceField>) {
  const current = await getExperience(userId, id);
  if (!current) return false;
  const plan = planProvenance(current.provenance, current, input, confirm);
  const byFields = (fields: ExperienceField[]) => and(eq(fieldProvenance.experienceId, id), inArray(fieldProvenance.field, fields));

  await db.batch([
    db.update(experiences).set({ ...input, updatedAt: new Date() }).where(and(eq(experiences.id, id), eq(experiences.userId, userId))),
    db.delete(fieldProvenance).where(byFields(plan.drop)),
    // An edited field is user input now; its numbers no longer need confirmation.
    db.delete(numericClaims).where(and(eq(numericClaims.experienceId, id), inArray(numericClaims.field, plan.drop))),
    db.update(fieldProvenance).set({ confirmedAt: new Date() }).where(byFields(plan.confirm)),
  ]);
  return true;
}

export async function deleteExperience(userId: string, id: string) {
  await db.delete(experiences).where(and(eq(experiences.id, id), eq(experiences.userId, userId)));
}

// Tag edits from the user: importance flags, removals, and new user-added tags.
export async function updateTags(userId: string, id: string, important: Set<string>, remove: string[], add: Tag[]) {
  const current = await getExperience(userId, id);
  if (!current) return false;
  const byName = (names: string[]) => and(eq(experienceTags.experienceId, id), inArray(experienceTags.name, names));
  const names = current.tags.map((t) => t.name);
  await db.batch([
    db.update(experienceTags).set({ important: true }).where(byName(names.filter((n) => important.has(n)))),
    db.update(experienceTags).set({ important: false }).where(byName(names.filter((n) => !important.has(n)))),
    db.delete(experienceTags).where(byName(remove)),
    ...(add.length ? [db.insert(experienceTags).values(add.map((t) => ({ ...t, experienceId: id }))).onConflictDoNothing()] : []),
  ]);
  return true;
}
