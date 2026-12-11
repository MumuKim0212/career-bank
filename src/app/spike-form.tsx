"use client";

import { useState } from "react";

// M0 spike UI: start a graph, then resume it in a second request.
export default function SpikeForm() {
  const [threadId, setThreadId] = useState<string>();
  const [result, setResult] = useState<string>("");

  async function call(body: object) {
    const res = await fetch("/api/spike", { method: "POST", body: JSON.stringify(body) });
    const json = await res.json();
    setResult(JSON.stringify(json, null, 2));
    return json;
  }

  return (
    <section>
      <h2>체크포인트 스파이크</h2>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const json = await call({ topic: new FormData(e.currentTarget).get("topic") });
          setThreadId(json.threadId);
        }}
      >
        <input name="topic" placeholder="주제" required />
        <button type="submit">시작</button>
      </form>
      {threadId && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await call({ threadId, edited: new FormData(e.currentTarget).get("edited") });
          }}
        >
          <input name="edited" placeholder="수정한 문장" required />
          <button type="submit">재개</button>
        </form>
      )}
      <pre>{result}</pre>
    </section>
  );
}
