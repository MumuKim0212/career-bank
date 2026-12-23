import { Link, Navigate, useLocation } from "react-router";
import { api, useAction, useMe } from "../api";
import { Failed, PageHead } from "../ui";

// Accepting refreshes `me`, which leads back to the page the visitor came for.
export function AcceptPage() {
  const from = useLocation().state?.from ?? "/";
  const me = useMe().data;
  const accept = useAction(() => api("/api/me/terms", "POST"));
  if (me?.termsAccepted) return <Navigate to={from} replace />;
  return (
    <main>
      <PageHead title="이용약관과 개인정보처리방침">수락한 뒤에 서비스를 쓸 수 있습니다.</PageHead>
      <section className="card narrow">
        <h2>확인할 문서</h2>
        <ul className="plain-list">
          <li>
            <Link to="/terms">이용약관</Link>
          </li>
          <li>
            <Link to="/privacy">개인정보처리방침</Link>
            <small>IP 주소와 접속 기록을 자동으로 수집하고, 운영자가 이력서와 자소서 본문을 볼 수 있습니다.</small>
          </li>
        </ul>
        <h2>수락하지 않으면</h2>
        <p>
          서비스를 쓸 수 없습니다. 이미 저장된 데이터는 그대로 있고, <Link to="/account">마이페이지</Link>에서 계정과 함께 지울 수
          있습니다.
        </p>
        <div className="form-actions">
          <button type="button" disabled={accept.isPending} onClick={() => accept.mutate()}>
            수락하고 계속
          </button>
        </div>
        <Failed error={accept.error} />
      </section>
    </main>
  );
}
