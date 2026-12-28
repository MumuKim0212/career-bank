import type { UseQueryResult } from "@tanstack/react-query";
import type { ComponentProps, FormEvent, ReactNode } from "react";
import { Link } from "react-router";
import { ApiError } from "./api";
import { splitNumbers } from "./text";

// 20 × 20 line icons. Each one stands beside a text that says the same, so screen readers skip them.
const ICONS = {
  layers: "M10 3l7 3.6-7 3.6-7-3.6zM3 10.2l7 3.6 7-3.6M3 13.6l7 3.6 7-3.6",
  tray: "M10 3v8.5M6.6 8.3l3.4 3.4 3.4-3.4M3 12.5V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-3.5",
  gauge: "M4 16.5V11M8 16.5v-10M12 16.5V9M16 16.5v-13",
  doc: "M5 2.8h6.6l3.9 3.9v10.5H5zM11.5 2.8v4h4M7.8 10.5h5M7.8 13.5h3.4",
  user: "M13.2 7a3.2 3.2 0 1 1-6.4 0a3.2 3.2 0 0 1 6.4 0zM4 16.8c.8-3 3-4.3 6-4.3s5.2 1.3 6 4.3",
  check: "M4.8 10.5l3.4 3.4 7-7.6",
  minus: "M6 10h8",
  bang: "M10 5.2V11M10 14.4v.1",
  search: "M14.2 9a5.2 5.2 0 1 1-10.4 0a5.2 5.2 0 0 1 10.4 0zM13 13l4 4",
  copy: "M8.8 7h5.9a1.8 1.8 0 0 1 1.8 1.8v5.9a1.8 1.8 0 0 1-1.8 1.8H8.8A1.8 1.8 0 0 1 7 14.7V8.8A1.8 1.8 0 0 1 8.8 7zM13 7V4.5a1 1 0 0 0-1-1H4.5a1 1 0 0 0-1 1V12a1 1 0 0 0 1 1H7",
  left: "M16 10H4M8.5 5.5L4 10l4.5 4.5",
  right: "M4 10h12M11.5 5.5L16 10l-4.5 4.5",
  plus: "M10 4.5v11M4.5 10h11",
};

export function Icon({ name }: { name: keyof typeof ICONS }) {
  return (
    <svg className="icon" viewBox="0 0 20 20" aria-hidden="true">
      <path d={ICONS[name]} />
    </svg>
  );
}

const MARKS = { ok: "check", bad: "bang", none: "minus", done: "check" } as const;

// `label` says what the shape and the color mean. It is left out where the text beside the mark already does.
export function Mark({ kind, label }: { kind: keyof typeof MARKS; label?: string }) {
  return (
    <span className={`mark is-${kind}`} role={label && "img"} aria-label={label}>
      <Icon name={MARKS[kind]} />
    </span>
  );
}

// A text with the numbers marked that the original does not have.
export function Marked({ text, numbers }: { text: string; numbers: string[] }) {
  return splitNumbers(text, numbers).map((part, i) =>
    i % 2 ? (
      <mark key={i} className="is-missing">
        {part}
      </mark>
    ) : (
      part
    ),
  );
}

export function PageHead(props: { title: string; back?: [to: string, label: string]; action?: ReactNode; children?: ReactNode }) {
  return (
    <>
      {props.back && (
        <Link className="back" to={props.back[0]}>
          <Icon name="left" />
          {props.back[1]}
        </Link>
      )}
      <div className="page-head">
        <div>
          <h1 className={props.title.length > 60 ? "is-long" : undefined}>{props.title}</h1>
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
    <ol className="steps">
      {labels.map((label, i) => (
        <li key={label} aria-current={i === current ? "step" : undefined}>
          {i < current && <Icon name="check" />}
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
