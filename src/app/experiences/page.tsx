import Link from "next/link";
import { requireUserId } from "@/auth";
import { listExperiences } from "@/db/experiences";

export const instant = false;

export default async function ExperiencesPage() {
  const rows = await listExperiences(await requireUserId());
  return (
    <main>
      <h1>경험</h1>
      <p>
        <Link href="/experiences/new">새 경험</Link> · <Link href="/import">이력서·대화로 가져오기</Link> · <Link href="/claims">수치 확인</Link> · <Link href="/cover-letters">자소서</Link>
      </p>
      {rows.length === 0 ? (
        <p>아직 경험이 없습니다.</p>
      ) : (
        <ul>
          {rows.map((r) => (
            <li key={r.id}>
              <Link href={`/experiences/${r.id}`}>{r.title}</Link>
              {r.project && ` · ${r.project}`}
              {r.organization && ` · ${r.organization}`}
              {(r.startMonth || r.endMonth) && ` · ${r.startMonth ?? ""}~${r.endMonth ?? ""}`}
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
