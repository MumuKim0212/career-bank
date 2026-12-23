import { Link, Navigate, useLocation } from "react-router";
import { api, useAction, useMe } from "../api";
import { Failed, PageHead } from "../ui";

// Accepting refreshes `me`, which leads back to the page the visitor came for.
export function AcceptPage() {
  const from = useLocation().state?.from ?? "/";
  const me = useMe().data;
  // The terms include the AI consent, which the API keeps on its own. Users who accepted before that are asked at /consent.
  const accept = useAction(async () => {
    await api("/api/me/consent", "POST");
    await api("/api/me/terms", "POST");
  });
  if (me?.termsAccepted) return <Navigate to={from} replace />;
  return (
    <main className="legal accept">
      <PageHead title="이용약관 동의" />
      <section className="card">
        <div className="doc-links">
          <Link to="/terms">
            이용약관 <span aria-hidden="true">→</span>
          </Link>
          <Link to="/privacy">
            개인정보처리방침 <span aria-hidden="true">→</span>
          </Link>
        </div>
        <p className="ai-note">AI 기능을 쓸 때 입력한 글을 Google로 보내는 데에도 동의합니다.</p>
        <button type="button" className="v2primary" disabled={accept.isPending} onClick={() => accept.mutate()}>
          동의하고 계속 <b aria-hidden="true">→</b>
        </button>
        <Failed error={accept.error} />
      </section>
    </main>
  );
}
