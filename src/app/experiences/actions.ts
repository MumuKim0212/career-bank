"use server";

import { redirect } from "next/navigation";
import { requireUserId } from "@/auth";
import { EXPERIENCE_FIELDS, type ExperienceField } from "@/db/schema";
import { createExperience, deleteExperience, updateExperience, updateTags, type ExperienceInput } from "@/db/experiences";
import { normalizeTags } from "@/lib/tech-dictionary";

const MAX_LEN = 10_000;
const MONTH_RE = /^\d{4}-\d{2}$/;

// Trust boundary: form data comes from the client.
function parse(form: FormData): ExperienceInput {
  const values = Object.fromEntries(
    EXPERIENCE_FIELDS.map((f) => {
      const v = String(form.get(f) ?? "").trim();
      if (v.length > MAX_LEN) throw new Error(`${f} too long`);
      return [f, v || null];
    }),
  ) as Record<ExperienceField, string | null>;
  if (!values.title) throw new Error("title required");
  for (const f of ["startMonth", "endMonth"] as const) {
    if (values[f] && !MONTH_RE.test(values[f])) throw new Error(`${f} must be YYYY-MM`);
  }
  return { ...values, title: values.title };
}

export async function createAction(form: FormData) {
  const userId = await requireUserId();
  const id = await createExperience(userId, parse(form));
  redirect(`/experiences/${id}`);
}

export async function updateAction(id: string, form: FormData) {
  const userId = await requireUserId();
  const confirm = new Set(
    form.getAll("confirm").map(String).filter((f): f is ExperienceField => (EXPERIENCE_FIELDS as readonly string[]).includes(f)),
  );
  if (!(await updateExperience(userId, id, parse(form), confirm))) redirect("/experiences");
  redirect(`/experiences/${id}`);
}

export async function deleteAction(id: string) {
  const userId = await requireUserId();
  await deleteExperience(userId, id);
  redirect("/experiences");
}

export async function tagsAction(id: string, form: FormData) {
  const userId = await requireUserId();
  const names = (key: string) => form.getAll(key).map(String);
  const add = normalizeTags(String(form.get("add") ?? "").slice(0, 1000).split(","));
  await updateTags(userId, id, new Set(names("important")), names("remove"), add);
  redirect(`/experiences/${id}`);
}
