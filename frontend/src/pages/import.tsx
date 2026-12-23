import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { type UnfinishedImport, api, useAction, useApi } from "../api";
import { Failed, Field, PageHead, submit } from "../ui";

const STATUS = { running: "처리 중", questions: "추가 질문에 답할 차례", failed: "실패, 다시 시도할 수 있음" };

// Step 1: optional file -> extracted text. Step 2: the user reviews and edits the text, then starts the decomposition.
export function ImportPage() {
  const navigate = useNavigate();
  const [text, setText] = useState("");
  const [fileName, setFileName] = useState("");
  const unfinished = useApi<UnfinishedImport[]>("/api/imports").data ?? [];
  const extract = useAction(async (form: FormData) => {
    const res = await api<{ text: string; fileName: string }>("/api/imports/extract", "POST", form);
    setText(res.text);
    setFileName(res.fileName);
  });
  const start = useAction(
    () => api<{ id: string }>("/api/imports", "POST", { content: text, fileName }),
    ({ id }) => navigate(`/import/${id}`),
  );
  return (
    <main>
      <PageHead title="경력 가져오기">이력서나 경력 설명을 경험 단위로 나눠 초안을 만듭니다.</PageHead>
      <div className="narrow">
        {unfinished.length > 0 && (
          <section className="card">
            <h2>끝나지 않은 가져오기</h2>
            <ul className="plain-list">
              {unfinished.map((i) => (
                <li key={i.id}>
                  <Link to={`/import/${i.id}`}>{i.name}</Link>
                  <small>{STATUS[i.status]}</small>
                </li>
              ))}
            </ul>
          </section>
        )}
        <p className="notice">
          입력한 내용은 경험 정리를 위해 Google Gemini API로 전송됩니다. 주민등록번호, 연락처, 주소, 사진 설명 같은 민감정보는
          올리기 전에 지우거나, 아래 텍스트에서 지운 뒤 진행하세요.
        </p>
        <form className="card" onSubmit={submit(extract.mutate)}>
          <h2>파일에서 텍스트 추출</h2>
          <Field
            label="이력서 파일"
            hint="PDF, DOCX, TXT · 5MB 이하. 스캔한 이미지 PDF는 지원하지 않습니다."
            type="file"
            name="file"
            accept=".pdf,.docx,.txt,.md"
            required
          />
          <button type="submit" className="secondary" disabled={extract.isPending}>
            {extract.isPending ? "추출 중…" : "텍스트 추출"}
          </button>
          <Failed error={extract.error} detail />
        </form>
        <form className="card" onSubmit={submit(() => start.mutate())}>
          <h2>{fileName ? "추출한 텍스트 확인" : "또는 직접 입력"}</h2>
          <Field
            label={fileName || "경력 내용"}
            hint={fileName ? "틀린 부분을 고친 뒤 시작하세요." : "이력서 내용을 붙여 넣거나 경력을 직접 적어 주세요."}
            value={text}
            onChange={(e: { target: { value: string } }) => setText(e.target.value)}
            rows={16}
            maxLength={50_000}
            required
          />
          <button type="submit" disabled={start.isPending || !text.trim()}>
            경험으로 나누기
          </button>
          <Failed error={start.error} />
        </form>
      </div>
    </main>
  );
}
