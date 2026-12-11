"use client";

import { useState } from "react";
import { extractAction, startAction } from "./actions";

// Step 1: optional file -> extracted text. Step 2: user reviews/edits the text, then starts decomposition.
export default function ImportForm() {
  const [text, setText] = useState("");
  const [fileName, setFileName] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  return (
    <>
      <form
        action={async (form) => {
          setBusy(true);
          const res = await extractAction(form);
          setBusy(false);
          if ("error" in res) return setError(res.error);
          setError("");
          setText(res.text);
          setFileName(res.fileName);
        }}
      >
        <label>
          이력서 파일(PDF, DOCX, TXT)
          <br />
          <input type="file" name="file" accept=".pdf,.docx,.txt,.md" required />
        </label>{" "}
        <button type="submit" disabled={busy}>
          텍스트 추출
        </button>
      </form>
      {error && <p role="alert">{error}</p>}

      <form action={startAction} onSubmit={() => setBusy(true)}>
        <p>
          <label>
            {fileName ? `추출한 텍스트(${fileName}) — 틀린 부분을 고친 뒤 시작하세요` : "또는 경력을 직접 적어 주세요"}
            <br />
            <textarea name="content" value={text} onChange={(e) => setText(e.target.value)} rows={20} cols={80} required />
          </label>
        </p>
        <input type="hidden" name="fileName" value={fileName} />
        <button type="submit" disabled={busy || !text.trim()}>
          {busy ? "처리 중…" : "경험으로 나누기"}
        </button>
      </form>
    </>
  );
}
