import type { ExperienceField } from "@/db/schema";

type Values = Partial<Record<ExperienceField, string | null>>;

// Decide provenance changes when the user saves an experience form.
// Editing an AI field makes it user input (drop provenance); confirming an unchanged draft sets confirmedAt.
export function planProvenance(
  ai: { field: ExperienceField; confirmedAt: Date | null }[],
  before: Values,
  after: Values,
  confirm: Set<ExperienceField>,
) {
  const changed = (f: ExperienceField) => (before[f] ?? "") !== (after[f] ?? "");
  return {
    drop: ai.filter((p) => changed(p.field)).map((p) => p.field),
    confirm: ai.filter((p) => !p.confirmedAt && !changed(p.field) && confirm.has(p.field)).map((p) => p.field),
  };
}
