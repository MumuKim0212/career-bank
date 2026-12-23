import { Link, useNavigate } from "react-router";
import { api, useAction } from "../api";
import { Failed, PageHead } from "../ui";

export function ConsentPage() {
  const navigate = useNavigate();
  const consent = useAction(() => api("/api/me/consent", "POST"));
  return (
    <main>
      <PageHead title="AI 기능 사용 동의">경력 가져오기와 자소서 작성은 동의한 뒤에 쓸 수 있습니다.</PageHead>
      <section className="card narrow">
        <h2>전송하는 내용</h2>
        <p>
          경력 가져오기와 자소서 생성·검증은 입력한 이력서, 경험, 스토리, 문항, 공고 텍스트를 Google Gemini API로 전송해
          처리합니다. 전화번호와 이메일은 가리지만 이름과 주소는 그대로 전송됩니다. 중계 서비스를 거칠 수 있고, 그 운영자도 내용을
          볼 수 있습니다.
        </p>
        <h2>동의하지 않으면</h2>
        <p>AI 기능은 쓸 수 없고, 경험 직접 입력과 편집은 그대로 쓸 수 있습니다.</p>
        <h2>데이터 삭제</h2>
        <p>저장된 데이터는 마이페이지의 &ldquo;계정과 데이터 전체 삭제&rdquo;로 언제든 모두 지울 수 있습니다.</p>
        <div className="form-actions">
          <button
            type="button"
            disabled={consent.isPending}
            onClick={() => consent.mutate(undefined, { onSuccess: () => navigate("/") })}
          >
            동의하고 계속
          </button>
          <Link to="/">동의하지 않음</Link>
        </div>
        <Failed error={consent.error} />
      </section>
    </main>
  );
}
