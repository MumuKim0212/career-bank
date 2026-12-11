import Link from "next/link";
import { connection } from "next/server";
import { auth, signIn, signOut } from "@/auth";
import SpikeForm from "./spike-form";
import { deleteAccountAction } from "./account/actions";

// Per-user page behind auth; nothing to prerender.
export const instant = false;

export default async function Home() {
  // Auth.js uses crypto before reading cookies; mark the render as request-time first.
  await connection();
  const session = await auth();

  if (!session?.user) {
    return (
      <form
        action={async () => {
          "use server";
          await signIn("google");
        }}
      >
        <button type="submit">구글로 로그인</button>
      </form>
    );
  }

  return (
    <main>
      <p>{session.user.email}</p>
      <p>
        <Link href="/experiences">경험 목록</Link>
      </p>
      <form
        action={async () => {
          "use server";
          await signOut();
        }}
      >
        <button type="submit">로그아웃</button>
      </form>
      <SpikeForm />
      <form action={deleteAccountAction}>
        <h2>계정과 데이터 전체 삭제</h2>
        <p>원문, 경험, 스토리, 자소서, AI 처리 기록까지 모두 지우며 되돌릴 수 없습니다.</p>
        <label>
          <input type="checkbox" name="confirm" required /> 모두 삭제하는 데 동의합니다
        </label>
        <button type="submit">전체 삭제</button>
      </form>
    </main>
  );
}
