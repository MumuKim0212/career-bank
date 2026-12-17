import Link from "next/link";
import { connection } from "next/server";
import { auth, signIn } from "@/auth";

// Per-user page behind auth; nothing to prerender.
export const instant = false;

export default async function Home() {
  // Auth.js uses crypto before reading cookies; mark the render as request-time first.
  await connection();
  const session = await auth();

  if (!session?.user) {
    return (
      <main className="home-page">
        <div className="home-intro">
          <span>CAREER DB</span>
          <h1>
            경험을 정리하고,
            <br />
            지원할 때 다시 꺼내 쓰세요.
          </h1>
          <p>내가 직접 한 일과 근거를 바탕으로 자기소개서 초안을 준비합니다.</p>
          <form
            action={async () => {
              "use server";
              await signIn("google");
            }}
          >
            <button type="submit">
              Google로 시작하기 <b>→</b>
            </button>
          </form>
        </div>
        <div className="home-trust">
          경험은 내 계정에 저장됩니다 <i /> AI 처리는 동의 후에만 시작됩니다
        </div>
      </main>
    );
  }

  return (
    <main className="home-page">
      <div className="home-intro">
        <span>YOUR CAREER WORKSPACE</span>
        <h1>
          경력을 모아두고
          <br />
          필요할 때 답변으로.
        </h1>
        <p>{session.user.email} 계정으로 저장됩니다.</p>
      </div>
      <div className="home-actions">
        <Link href="/experiences">
          <small>01 · CAREER DB</small>
          <b>경험 정리</b>
          <span>경험과 스토리를 관리합니다. ↗</span>
        </Link>
        <Link href="/import">
          <small>02 · IMPORT</small>
          <b>경력 가져오기</b>
          <span>이력서에서 경험을 추출합니다. ↗</span>
        </Link>
        <Link href="/cover-letters">
          <small>03 · WRITING</small>
          <b>자소서 작성</b>
          <span>문항에 맞는 경험을 선택합니다. ↗</span>
        </Link>
      </div>
    </main>
  );
}
