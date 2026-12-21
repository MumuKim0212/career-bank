import Link from "next/link";
import { requireConsent } from "@/auth";
import { listCoverLetters } from "@/db/cover-letters";
import { startCoverAction } from "./actions";

export const instant = false;
export const maxDuration = 60;

export default async function CoverLettersPage() {
  const rows = await listCoverLetters(await requireConsent());
  return (
    <main>
      <h1>자소서</h1>
      <ol className="real-progress">
        <li aria-current="step">문항 입력</li>
        <li>경험 선택</li>
        <li>초안 확인</li>
      </ol>
      <form action={startCoverAction}>
        <p>
          <label>
            문항
            <br />
            <textarea name="question" rows={3} cols={60} required maxLength={2000} />
          </label>
        </p>
        <p>
          <label>
            글자수(공백 포함) <input name="charLimit" type="number" min={100} max={5000} defaultValue={1000} required />
          </label>
        </p>
        <p>
          <label>
            채용 공고(선택)
            <br />
            <textarea name="posting" rows={5} cols={60} maxLength={20000} />
          </label>
        </p>
        <button type="submit">경험 추천받기</button>
      </form>
      <h2>지난 문항</h2>
      <ul>
        {rows.map((r) => (
          <li key={r.id}>
            <Link href={`/cover-letters/${r.id}`}>{r.question.slice(0, 60)}</Link>
            {!r.content && " (작성 전)"}
          </li>
        ))}
      </ul>
      <Link href="/experiences">경험 목록</Link>
    </main>
  );
}
