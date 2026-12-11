import Link from "next/link";
import { requireConsent } from "@/auth";
import ImportForm from "./import-form";

export const instant = false;
export const maxDuration = 60; // decomposition is one LLM call

export default async function ImportPage() {
  await requireConsent();
  return (
    <main>
      <h1>경력 가져오기</h1>
      <p>
        입력한 내용은 경험 정리를 위해 Google Gemini API로 전송됩니다. 주민등록번호, 연락처, 주소, 사진 설명 같은
        민감정보는 올리기 전에 지우거나, 아래 추출된 텍스트에서 지운 뒤 진행하세요.
      </p>
      <ImportForm />
      <Link href="/experiences">경험 목록</Link>
    </main>
  );
}
