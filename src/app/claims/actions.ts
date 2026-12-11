"use server";

import { redirect } from "next/navigation";
import { requireUserId } from "@/auth";
import { updateClaims, type ClaimStatus, type ClaimUpdate } from "@/db/claims";

const CHOICES: ClaimStatus[] = ["correct", "exact_value", "narrative_only", "unknown"];

// Trust boundary: only s:<id> radios with a known status; exact_value needs a value. Unanswered stays unconfirmed.
export async function saveClaimsAction(form: FormData) {
  const userId = await requireUserId();
  const updates: ClaimUpdate[] = [];
  for (const [name, raw] of form.entries()) {
    if (!name.startsWith("s:")) continue;
    const id = name.slice(2);
    const status = String(raw) as ClaimStatus;
    if (!CHOICES.includes(status)) continue;
    const value = String(form.get(`v:${id}`) ?? "").trim().slice(0, 100);
    if (status === "exact_value" && !value) continue;
    updates.push({ id, status, exactValue: status === "exact_value" ? value : null });
  }
  await updateClaims(userId, updates);
  redirect("/claims");
}
