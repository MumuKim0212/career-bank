import { Link, Navigate, useLocation } from "react-router";
import { api, useAction, useMe } from "../api";
import { Failed, PageHead, submit } from "../ui";

// Accepting refreshes `me`, which leads back to the page the visitor came for.
export function AcceptPage() {
  const from = useLocation().state?.from ?? "/";
  const me = useMe().data;
  // AI consent stays a choice of its own: the service works without it. Those who skip it are asked at /consent later.
  const accept = useAction(async (ai: boolean) => {
    if (ai) await api("/api/me/consent", "POST");
    await api("/api/me/terms", "POST");
  });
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
            <dd>
              AI 기능에 동의하면 입력한 이력서, 경험, 스토리, 문항, 공고 텍스트를 Google Gemini API로 보냅니다. 전화번호와
              이메일은 가리지만 이름과 주소는 그대로 전송됩니다. 중계 서비스를 거칠 수 있고, 그 운영자도 내용을 볼 수 있습니다.
            </dd>
            <dt>AI가 만든 글</dt>
            <dd>사실과 다른 내용이 있을 수 있으니 제출하기 전에 직접 확인해야 합니다.</dd>
          </dl>
        </section>
        <form className="card" onSubmit={submit((form) => accept.mutate(form.has("ai")))}>
          <h2>문서 전체 보기</h2>
          <div className="doc-links">
            <Link to="/terms">
              이용약관 <span aria-hidden="true">→</span>
            </Link>
            <Link to="/privacy">
              개인정보처리방침 <span aria-hidden="true">→</span>
            </Link>
          </div>
          {!me?.llmConsent && (
            <div className="ai-consent">
              <label>
                <input type="checkbox" name="ai" aria-describedby="ai-consent-hint" /> AI 기능 사용에 동의합니다 (선택)
              </label>
              <p id="ai-consent-hint">
                경력 가져오기와 자소서 작성에 필요합니다. 동의하지 않아도 경험은 직접 정리할 수 있고, 나중에 동의할 수 있습니다.
              </p>
            </div>
          )}
          <button type="submit" className="v2primary" disabled={accept.isPending}>
            수락하고 계속 <b aria-hidden="true">→</b>
          </button>
          <Failed error={accept.error} />
          <p className="decline">
            수락하지 않으면 서비스를 쓸 수 없습니다. 이미 저장된 데이터는 그대로 있고, <Link to="/account">마이페이지</Link>에서
            계정과 함께 지울 수 있습니다.
          </p>
        </form>
      </div>
    </main>
  );
}
