import { Link, Navigate } from "react-router";
import { API, useMe } from "../api";
import { Loaded } from "../ui";

export function HomePage() {
  return (
    <Loaded query={useMe()}>
      {(me) =>
        me && !me.termsAccepted ? (
          <Navigate to="/accept" replace />
        ) : me ? (
          <main className="home-page">
            <div className="home-intro">
              <h1>
                경력을 모아두고
                <br />
                필요할 때 답변으로.
              </h1>
              <p>{me.email} 계정으로 저장됩니다.</p>
            </div>
            <div className="home-actions">
              <Link to="/experiences">
                <b>경험 정리</b>
                <span>경험과 스토리를 관리합니다.</span>
              </Link>
              <Link to="/import">
                <b>경력 가져오기</b>
                <span>이력서에서 경험을 추출합니다.</span>
              </Link>
              <Link to="/cover-letters">
                <b>자소서 작성</b>
                <span>문항에 맞는 경험을 선택합니다.</span>
              </Link>
            </div>
          </main>
        ) : (
          <main className="home-page">
            <div className="home-intro">
              <h1>
                경험을 정리하고,
                <br />
                지원할 때 다시 꺼내 쓰세요.
              </h1>
              <p>내가 직접 한 일과 근거를 바탕으로 자기소개서 초안을 준비합니다.</p>
              <a className="v2primary link-button" href={`${API}/auth/google/login`}>
                Google로 시작하기 <b>→</b>
              </a>
            </div>
            <div className="home-trust">
              경험은 내 계정에 저장됩니다 <i /> AI 처리는 직접 실행할 때만 시작됩니다 <i /> <Link to="/terms">이용약관</Link>{" "}
              <i /> <Link to="/privacy">개인정보처리방침</Link>
            </div>
          </main>
        )
      }
    </Loaded>
  );
}
