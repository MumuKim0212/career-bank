"use server";

import { redirect } from "next/navigation";
import { requireUserId } from "@/auth";
import { db } from "@/db";
import { coverLetters } from "@/db/schema";
import { getCoverLetter } from "@/db/cover-letters";
import { chooseCover, retryCover, startCover } from "@/llm/cover-letter/graph";

// Trust boundary: form data comes from the client.
export async function startCoverAction(form: FormData) {
  const userId = await requireUserId();
  const question = String(form.get("question") ?? "").trim();
  const charLimit = Number(form.get("charLimit"));
  const posting = String(form.get("posting") ?? "").trim() || null;
  if (!question || question.length > 2000) throw new Error("question must be 1..2000 chars");
  if (!Number.isInteger(charLimit) || charLimit < 100 || charLimit > 5000) throw new Error("charLimit must be 100..5000");
  if (posting && posting.length > 20_000) throw new Error("posting too long");

  const [row] = await db.insert(coverLetters).values({ userId, question, charLimit, posting }).returning({ id: coverLetters.id });
  // The question is saved first; on LLM failure the page offers a retry.
  await startCover(userId, row.id, { question, charLimit, posting }).catch((e) => console.error("cover recommend failed", row.id, e));
  redirect(`/cover-letters/${row.id}`);
}

export async function chooseAction(id: string, form: FormData) {
  const userId = await requireUserId();
  if (!(await getCoverLetter(userId, id))) redirect("/cover-letters");
  const ids = form.getAll("pick").map(String).slice(0, 10);
  if (ids.length > 0) await chooseCover(userId, id, ids).catch((e) => console.error("cover generate failed", id, e));
  redirect(`/cover-letters/${id}`);
}

export async function retryCoverAction(id: string) {
  const userId = await requireUserId();
  if (!(await getCoverLetter(userId, id))) redirect("/cover-letters");
  await retryCover(userId, id).catch((e) => console.error("cover retry failed", id, e));
  redirect(`/cover-letters/${id}`);
}
