import type { UseQueryResult } from "@tanstack/react-query";
import type { ComponentProps, FormEvent, ReactNode } from "react";
import { Link } from "react-router";
import { ApiError } from "./api";

export function PageHead(props: { title: ReactNode; back?: [to: string, label: string]; action?: ReactNode; children?: ReactNode }) {
  return (
    <>
      {props.back && (
        <Link className="quiet-link back-link" to={props.back[0]}>
          ← {props.back[1]}
        </Link>
      )}
      <div className="v2pagehead">
        <div>
          <h1>{props.title}</h1>
          {props.children && <p>{props.children}</p>}
        </div>
        {props.action}
      </div>
    </>
  );
}

export function NotFound() {
  return (
    <main>
      <PageHead title="찾을 수 없습니다">주소가 잘못됐거나 삭제된 내용입니다.</PageHead>
      <Link to="/">처음으로</Link>
    </main>
  );
}

export function Broken({ retry }: { retry: () => void }) {
  return (
    <main>
      <PageHead title="문제가 발생했습니다">서비스가 작동하지 않습니다. 잠시 후 다시 시도해 주세요.</PageHead>
      <button type="button" onClick={retry}>
        다시 시도
      </button>
    </main>
  );
}

// Loading, not-found and failure states of a page's query.
export function Loaded<T>({ query, children }: { query: UseQueryResult<T>; children: (data: T) => ReactNode }) {
  if (query.data !== undefined) return children(query.data);
  if (query.error instanceof ApiError && query.error.status === 404) return <NotFound />;
  if (query.error) return <Broken retry={() => void query.refetch()} />;
  return (
    <main>
      <p role="status">불러오는 중…</p>
    </main>
  );
}

// `detail` shows the server's own message (written for the user) instead of the general one. A 429 (AI stopped, the daily
// limit reached or too many steps at once) always does: it says when to try again.
export function Failed({ error, detail = false }: { error: Error | null; detail?: boolean }) {
  if (!error) return null;
  const own = error instanceof ApiError && (error.status === 429 || (detail && error.status < 500)) && error.message;
  return (
    <p className="failed" role="alert">
      {own || "처리하지 못했습니다. 잠시 후 다시 시도해 주세요."}
    </p>
  );
}

// The run continues on the server, so leaving the page is safe.
export function Waiting({ children }: { children: ReactNode }) {
  return (
    <div className="card waiting" role="status">
      <b>{children}</b>
      <p>수십 초 걸릴 수 있습니다. 끝나면 화면이 바뀌고, 이 화면을 닫아도 처리는 계속됩니다.</p>
    </div>
  );
}

export function Steps({ labels, current }: { labels: string[]; current: number }) {
  return (
    <ol className="real-progress">
      {labels.map((label, i) => (
        <li key={label} aria-current={i === current ? "step" : undefined}>
          {label}
        </li>
      ))}
    </ol>
  );
}

type FieldProps = { label: ReactNode; hint?: string } & (
  | ({ rows: number } & ComponentProps<"textarea">)
  | ({ rows?: undefined } & ComponentProps<"input">)
);

export function Field({ label, hint, ...props }: FieldProps) {
  return (
    <label className="field">
      {label}
      {hint && <small>{hint}</small>}
      {props.rows === undefined ? <input maxLength={10_000} {...props} /> : <textarea maxLength={10_000} {...props} />}
    </label>
  );
}

export const submit = (run: (form: FormData) => void) => (e: FormEvent<HTMLFormElement>) => {
  e.preventDefault();
  run(new FormData(e.currentTarget));
};
