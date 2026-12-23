import { api, useAction, useMe } from "../api";
import { Failed, PageHead, submit } from "../ui";

export function AccountPage() {
  const me = useMe().data;
  // A full load drops everything cached for the deleted user.
  const remove = useAction(
    () => api("/api/me", "DELETE", { confirm: true }),
    () => window.location.assign("/"),
  );
  return (
    <main>
      <PageHead title="마이페이지">{me?.email} 계정으로 저장됩니다.</PageHead>
      <form className="account-delete" onSubmit={submit(() => remove.mutate())}>
        <h2>계정과 데이터 전체 삭제</h2>
        <p>원문, 경험, 스토리, 자소서, AI 처리 기록, 접속 기록을 모두 삭제합니다. 되돌릴 수 없습니다.</p>
        <label>
          <input type="checkbox" required /> 모두 삭제하는 데 동의합니다
        </label>
        <button type="submit" disabled={remove.isPending}>
          계정 전체 삭제
        </button>
        <Failed error={remove.error} detail />
      </form>
    </main>
  );
}
