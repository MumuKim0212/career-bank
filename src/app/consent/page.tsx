import Link from "next/link";
import { requireUserId } from "@/auth";
import { consentAction } from "../account/actions";

export const instant = false;

export default async function ConsentPage() {
  await requireUserId();
  return (
    <main>
      <h1>AI 기능 사용 동의</h1>
      <p>
        경력 가져오기와 자소서 생성·검증은 입력한 이력서, 경험, 스토리, 문항, 공고 텍스트를 Google Gemini API로
        전송해 처리합니다.
      </p>
      <p>동의하지 않으면 AI 기능은 쓸 수 없고, 경험 직접 입력과 편집은 그대로 쓸 수 있습니다.</p>
      <p>저장된 데이터는 마이페이지의 &quot;계정과 데이터 전체 삭제&quot;로 언제든 모두 지울 수 있습니다.</p>
      <form action={consentAction}>
        <button type="submit">동의하고 계속</button>
      </form>
      <Link href="/">동의하지 않음</Link>
    </main>
  );
}
