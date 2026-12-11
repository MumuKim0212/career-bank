import Link from "next/link";
import { requireUserId } from "@/auth";
import { createAction } from "../actions";
import ExperienceFields from "../experience-fields";

export const instant = false;

export default async function NewExperiencePage() {
  await requireUserId();
  return (
    <main>
      <h1>새 경험</h1>
      <form action={createAction}>
        <ExperienceFields />
        <button type="submit">저장</button>
      </form>
      <Link href="/experiences">목록</Link>
    </main>
  );
}
