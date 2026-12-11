import Link from "next/link";
import { requireUserId } from "@/auth";
import ImportForm from "./import-form";

export const instant = false;
export const maxDuration = 60; // decomposition is one LLM call

export default async function ImportPage() {
  await requireUserId();
  return (
    <main>
      <h1>경력 가져오기</h1>
      <ImportForm />
      <Link href="/experiences">경험 목록</Link>
    </main>
  );
}
