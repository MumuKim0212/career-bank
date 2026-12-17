import { auth, requireUserId } from "@/auth";
import { deleteAccountAction } from "./actions";

export const instant = false;

export default async function AccountPage() {
  await requireUserId();
  const session = await auth();
  return (
    <main>
      <div className="v2pagehead">
        <div>
          <span className="v2kicker">MY PAGE</span>
          <h1>마이페이지</h1>
          <p>{session?.user?.email} 계정으로 저장됩니다.</p>
        </div>
      </div>
      <form className="account-delete" action={deleteAccountAction}>
        <h2>계정과 데이터 전체 삭제</h2>
        <p>원문, 경험, 스토리, 자소서, AI 처리 기록을 모두 삭제합니다. 되돌릴 수 없습니다.</p>
        <label>
          <input type="checkbox" name="confirm" required /> 모두 삭제하는 데 동의합니다
        </label>
        <button type="submit">계정 전체 삭제</button>
      </form>
    </main>
  );
}
