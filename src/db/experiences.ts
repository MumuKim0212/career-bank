import { and, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { experiences, fieldProvenance, type ExperienceField } from "@/db/schema";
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

export async function getExperience(userId: string, id: string) {
  const [exp] = await db.select().from(experiences).where(and(eq(experiences.id, id), eq(experiences.userId, userId)));
  if (!exp) return null;
  const provenance = await db.select().from(fieldProvenance).where(eq(fieldProvenance.experienceId, id));
  return { ...exp, provenance };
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
    db.update(fieldProvenance).set({ confirmedAt: new Date() }).where(byFields(plan.confirm)),
  ]);
  return true;
}

export async function deleteExperience(userId: string, id: string) {
  await db.delete(experiences).where(and(eq(experiences.id, id), eq(experiences.userId, userId)));
}
