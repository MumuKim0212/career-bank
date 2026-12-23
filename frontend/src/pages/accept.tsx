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
    <main className="legal">
      <PageHead title="시작하기 전에 확인해 주세요">이용약관과 개인정보처리방침을 수락하면 서비스를 쓸 수 있습니다.</PageHead>
      <div className="two-col">
        <section>
          <h2>꼭 알아둘 내용</h2>
          {/* A summary of legal.tsx: change both together. */}
          <dl className="facts">
            <dt>운영자의 열람</dt>
            <dd>운영자는 문제를 확인하기 위해 이력서와 자소서 본문을 볼 수 있습니다.</dd>
            <dt>자동 수집</dt>
            <dd>IP 주소와 접속 기록, 오류 기록을 자동으로 수집하고 90일이 지나면 삭제합니다.</dd>
            <dt>AI 전송</dt>
            <dd>AI 기능 사용에 따로 동의한 뒤에만 입력한 글을 Google로 보냅니다. 중계 서비스를 거칠 수 있습니다.</dd>
            <dt>AI가 만든 글</dt>
            <dd>사실과 다른 내용이 있을 수 있으니 제출하기 전에 직접 확인해야 합니다.</dd>
          </dl>
        </section>
        <section className="card">
          <h2>문서 전체 보기</h2>
          <div className="doc-links">
            <Link to="/terms">
              이용약관 <span aria-hidden="true">→</span>
            </Link>
            <Link to="/privacy">
              개인정보처리방침 <span aria-hidden="true">→</span>
            </Link>
          </div>
          <button type="button" className="v2primary" disabled={accept.isPending} onClick={() => accept.mutate()}>
            수락하고 계속 <b aria-hidden="true">→</b>
          </button>
          <Failed error={accept.error} />
          <p className="decline">
            수락하지 않으면 서비스를 쓸 수 없습니다. 이미 저장된 데이터는 그대로 있고, <Link to="/account">마이페이지</Link>에서
            계정과 함께 지울 수 있습니다.
          </p>
        </section>
      </div>
    </main>
  );
}
