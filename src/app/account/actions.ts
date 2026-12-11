"use server";

import { eq, sql } from "drizzle-orm";
import { redirect } from "next/navigation";
import { requireUserId } from "@/auth";
import { db } from "@/db";
import { users } from "@/db/schema";

export async function consentAction() {
  const userId = await requireUserId();
  await db.update(users).set({ llmConsentAt: new Date() }).where(eq(users.id, userId));
  redirect("/");
}

// Deletes the user row (all owned tables cascade) and every LangGraph thread scoped to the user.
export async function deleteAccountAction(form: FormData) {
  const userId = await requireUserId();
  if (form.get("confirm") !== "on") throw new Error("confirmation required");
  const prefix = `${userId}:`; // all thread ids are `${userId}:...`
  await db.batch([
    db.execute(sql`delete from langgraph.checkpoint_writes where starts_with(thread_id, ${prefix})`),
    db.execute(sql`delete from langgraph.checkpoint_blobs where starts_with(thread_id, ${prefix})`),
    db.execute(sql`delete from langgraph.checkpoints where starts_with(thread_id, ${prefix})`),
    db.delete(users).where(eq(users.id, userId)),
  ]);
  redirect("/");
}
