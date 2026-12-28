import { Link, Navigate, useLocation } from "react-router";
import { api, useAction, useMe } from "../api";
import { Failed, Icon, PageHead } from "../ui";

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
    <main className="accept">
      <PageHead title="이용약관 동의" />
      <div className="doc-links">
        <Link to="/terms">
          이용약관
          <Icon name="right" />
        </Link>
        <Link to="/privacy">
          개인정보처리방침
          <Icon name="right" />
        </Link>
      </div>
      <p>AI 기능을 쓸 때 입력한 글을 Google로 보내는 데에도 동의합니다.</p>
      <button type="button" disabled={accept.isPending} onClick={() => accept.mutate()}>
        동의하고 계속
      </button>
      <Failed error={accept.error} />
    </main>
  );
}
