"use server";

import { and, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { requireConsent, requireUserId } from "@/auth";
import { db } from "@/db";
import { coverLetters } from "@/db/schema";
import { getCoverLetter } from "@/db/cover-letters";
import { trackError } from "@/db/last-error";
import { splitSegments } from "@/lib/verify";
import { answerCover, chooseCover, retryCover, startCover } from "@/llm/cover-letter/graph";
import { runWithRetry } from "@/llm/retry";

// Trust boundary: form data comes from the client.
export async function startCoverAction(form: FormData) {
  const userId = await requireConsent();
  const question = String(form.get("question") ?? "").trim();
  const charLimit = Number(form.get("charLimit"));
  const posting = String(form.get("posting") ?? "").trim() || null;
  if (!question || question.length > 2000) throw new Error("question must be 1..2000 chars");
  if (!Number.isInteger(charLimit) || charLimit < 100 || charLimit > 5000) throw new Error("charLimit must be 100..5000");
  if (posting && posting.length > 20_000) throw new Error("posting too long");

  const [row] = await db.insert(coverLetters).values({ userId, question, charLimit, posting }).returning({ id: coverLetters.id });
  // The question is saved first; on LLM failure the page offers a retry.
  await trackError(
    "cover",
    userId,
    row.id,
    runWithRetry(
      () => startCover(userId, row.id, { question, charLimit, posting }),
      () => retryCover(userId, row.id),
    ),
  );
  redirect(`/cover-letters/${row.id}`);
}

export async function chooseAction(id: string, form: FormData) {
  const userId = await requireConsent();
  if (!(await getCoverLetter(userId, id))) redirect("/cover-letters");
  const ids = form.getAll("pick").map(String).slice(0, 10);
  if (ids.length > 0)
    await trackError(
      "cover",
      userId,
      id,
      runWithRetry(
        () => chooseCover(userId, id, ids),
        () => retryCover(userId, id),
      ),
    );
  redirect(`/cover-letters/${id}`);
}

// Follow-up answers before generation; "skip" generates without them.
export async function answerCoverAction(id: string, form: FormData) {
  const userId = await requireConsent();
  if (!(await getCoverLetter(userId, id))) redirect("/cover-letters");
  const skip = form.get("skip") !== null;
  const answers = [0, 1, 2].map((i) => (skip ? "" : String(form.get(`a:${i}`) ?? "").trim().slice(0, 2000)));
  await trackError(
    "cover",
    userId,
    id,
    runWithRetry(
      () => answerCover(userId, id, answers),
      () => retryCover(userId, id),
    ),
  );
  redirect(`/cover-letters/${id}`);
}

export async function retryCoverAction(id: string) {
  const userId = await requireConsent();
  if (!(await getCoverLetter(userId, id))) redirect("/cover-letters");
  const retry = () => retryCover(userId, id);
  await trackError("cover", userId, id, runWithRetry(retry, retry));
  redirect(`/cover-letters/${id}`);
}

const DECISIONS = ["delete", "evidence", "keep"] as const;

// User decisions on ungrounded sentences. Deleting removes the sentence from the text; every choice is recorded.
export async function decideAction(id: string, form: FormData) {
  const userId = await requireUserId();
  const cover = await getCoverLetter(userId, id);
  if (!cover?.content || !cover.verification) redirect("/cover-letters");
  const verification = cover.verification.map((v, i) => {
    const decision = String(form.get(`d:${i}`) ?? "") as (typeof DECISIONS)[number];
    if (v.grounded || v.decision || !DECISIONS.includes(decision)) return v;
    const evidence = String(form.get(`e:${i}`) ?? "").trim().slice(0, 2000);
    if (decision === "evidence" && !evidence) return v;
    return { ...v, decision, ...(decision === "evidence" && { evidence }) };
  });
  const deleted = new Set(verification.filter((v) => v.decision === "delete").map((v) => v.text));
  const content = splitSegments(cover.content)
    .filter((seg) => !deleted.has(seg.trim()))
    .join("")
    .trim();
  await db.update(coverLetters).set({ content, verification }).where(and(eq(coverLetters.id, id), eq(coverLetters.userId, userId)));
  redirect(`/cover-letters/${id}`);
}

// Success metric: the user marks the letter as finished for a real application (toggle).
export async function completeAction(id: string, done: boolean) {
  const userId = await requireUserId();
  await db
    .update(coverLetters)
    .set({ completedAt: done ? new Date() : null })
    .where(and(eq(coverLetters.id, id), eq(coverLetters.userId, userId)));
  redirect(`/cover-letters/${id}`);
}
