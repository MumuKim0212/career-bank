import { useApi } from "../api";
import { Loaded, PageHead } from "../ui";

type AdminError = { kind: "import" | "cover_letter"; id: string; email: string | null; error: string; createdAt: string };
const KINDS = { import: "가져오기", cover_letter: "자소서" };

// Not linked from the menu. The API answers 404 to everyone but the admin, so others see "not found".
export function AdminErrorsPage() {
  const errors = useApi<AdminError[]>("/api/admin/errors");
  return (
    <Loaded query={errors}>
      {(rows) => (
        <main>
          <PageHead title="AI 처리 오류">작업마다 마지막 실패 1건입니다. 다시 시도해 성공하면 사라집니다.</PageHead>
          <section className="card">
            {rows.length === 0 && <p>남아 있는 오류가 없습니다.</p>}
            <ul className="plain-list">
              {rows.map((e) => (
                <li key={e.id} className="admin-error">
                  {e.error}
                  <small>
                    {KINDS[e.kind]} · {e.email} · {new Date(`${e.createdAt}Z`).toLocaleString("ko-KR")} 등록 · {e.id}
                  </small>
                </li>
              ))}
            </ul>
          </section>
        </main>
      )}
    </Loaded>
  );
}
