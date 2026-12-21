"use server";

import { redirect } from "next/navigation";
import { extractText } from "unpdf";
import mammoth from "mammoth";
import { requireConsent, requireUserId } from "@/auth";
import { db } from "@/db";
import { trackError } from "@/db/last-error";
import { sources } from "@/db/schema";
import { resumeIngest, retryIngest, startIngest } from "@/llm/ingest/graph";
import { runWithRetry } from "@/llm/retry";

const MAX_FILE = 5 * 1024 * 1024;
const MAX_TEXT = 50_000;

// Returns extracted text for the user to review and fix before anything is saved.
export async function extractAction(form: FormData): Promise<{ text: string; fileName: string } | { error: string }> {
  await requireUserId();
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "파일을 선택하세요." };
  if (file.size > MAX_FILE) return { error: "5MB 이하 파일만 올릴 수 있습니다." };

  const name = file.name.toLowerCase();
  const buf = new Uint8Array(await file.arrayBuffer());
  let text: string;
  try {
    if (name.endsWith(".pdf")) text = (await extractText(buf, { mergePages: true })).text;
    else if (name.endsWith(".docx")) text = (await mammoth.extractRawText({ buffer: Buffer.from(buf) })).value;
    else if (name.endsWith(".txt") || name.endsWith(".md")) text = new TextDecoder().decode(buf);
    else return { error: "PDF, DOCX, TXT 파일만 지원합니다." };
  } catch (e) {
    console.error("extract failed", e); // corrupt or encrypted file
    return { error: "파일을 읽지 못했습니다. 다른 파일로 시도해 주세요." };
  }

  text = text.trim();
  if (!text) return { error: "텍스트를 찾지 못했습니다. 스캔한 이미지 PDF는 지원하지 않습니다." };
  return { text: text.slice(0, MAX_TEXT), fileName: file.name };
}

export async function startAction(form: FormData) {
  const userId = await requireConsent();
  const content = String(form.get("content") ?? "").trim();
  const fileName = String(form.get("fileName") ?? "").trim() || null;
  if (!content || content.length > MAX_TEXT) throw new Error("content must be 1..50000 chars");

  const [row] = await db
    .insert(sources)
    .values({ userId, kind: fileName ? "resume" : "chat", fileName, content })
    .returning({ id: sources.id });
  // The source is saved first; on LLM failure the status page offers a retry instead of losing the text.
  await trackError("source", userId, row.id, runWithRetry(() => startIngest(userId, row.id, content), () => retryIngest(userId, row.id)));
  redirect(`/import/${row.id}`);
}

export async function retryAction(sourceId: string) {
  const userId = await requireConsent();
  const retry = () => retryIngest(userId, sourceId);
  await trackError("source", userId, sourceId, runWithRetry(retry, retry));
  redirect(`/import/${sourceId}`);
}

export async function answerAction(sourceId: string, form: FormData) {
  const userId = await requireConsent();
  const answers: Record<string, string> = {};
  for (const [k, v] of form) if (k.startsWith("q:")) answers[k.slice(2)] = String(v).slice(0, 10_000);
  await trackError(
    "source",
    userId,
    sourceId,
    runWithRetry(
      () => resumeIngest(userId, sourceId, answers),
      () => retryIngest(userId, sourceId),
    ),
  );
  redirect(`/import/${sourceId}`);
}
