import Link from "next/link";
import { requireUserId } from "@/auth";
import { listClaims } from "@/db/claims";
import { saveClaimsAction } from "./actions";
import ClaimReviewCard from "./claim-review-card";

export const instant = false;

// The sentence that contains the claim, for context.
const sentenceOf = (text: string | null, claim: string) => text?.split(/\n|(?<=[.!?])\s/).find((s) => s.includes(claim)) ?? "";

export default async function ClaimsPage() {
  const rows = await listClaims(await requireUserId());
  const pendingCount = rows.filter(({ claim }) => claim.status === "unconfirmed").length;

  return (
    <main className="claims-page">
      <header className="claims-page-head">
        <div>
          <span className="v2kicker">REVIEW AI DRAFTS</span>
          <h1>수치 확인</h1>
          <p>원문에 같은 표기가 없는 수치를 확인하세요. 확인 전인 수치는 자기소개서 생성에 사용되지 않습니다.</p>
        </div>
        {rows.length > 0 && (
          <span className="claims-count">{pendingCount ? `${pendingCount}개 확인 필요` : "모두 확인했어요"}</span>
        )}
      </header>
      {rows.length === 0 ? (
        <section className="claims-empty">
          <span className="claims-empty-mark">✓</span>
          <h2>지금 확인할 수치가 없습니다</h2>
          <p>AI 초안에 원문으로 확인되지 않은 수치가 생기면 이곳에서 검토할 수 있어요. 확인 전인 수치는 자소서에 반영되지 않습니다.</p>
          <Link href="/experiences">경험 목록 보기 <span aria-hidden="true">↗</span></Link>
        </section>
      ) : (
        <form className="claims-review-form" action={saveClaimsAction}>
          <div className="claims-review-list">
            {rows.map(({ claim: c, experience: e }) => (
              <ClaimReviewCard
                key={c.id}
                id={c.id}
                title={e.title}
                claim={c.claim}
                sentence={sentenceOf(e[c.field], c.claim)}
                status={c.status}
                exactValue={c.exactValue}
              />
            ))}
          </div>
          <footer className="claims-review-footer">
            <span>저장하지 않은 선택은 적용되지 않습니다.</span>
            <button type="submit">검토 결과 저장</button>
          </footer>
        </form>
      )}
    </main>
  );
}
