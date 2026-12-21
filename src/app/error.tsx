"use client";

import { useEffect } from "react";

export default function Error({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => console.error(error), [error]);
  return (
    <main>
      <h1>문제가 발생했습니다</h1>
      <p>서비스가 작동하지 않습니다. 잠시 후 다시 시도해 주세요.</p>
      <button type="button" onClick={() => retry()}>
        다시 시도
      </button>
    </main>
  );
}
