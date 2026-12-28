import { useMutation } from "@tanstack/react-query";
import { Fragment, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Link, useSearchParams } from "react-router";
import {
  type Claim,
  type CoverLetter,
  type Experience,
  type ExperienceField,
  type ExperienceItem,
  type Story,
  api,
  useApi,
} from "../api";
import { LABELS, toMarkdown } from "../markdown";
import { period } from "../text";
import { Failed, Icon, Loaded, Mark, Marked, PageHead } from "../ui";

type Row = ExperienceItem & { tags: string[] };

async function download() {
  const text = toMarkdown(await api<Record<ExperienceField, string | null>[]>("/api/experiences/export"));
  const url = URL.createObjectURL(new Blob([text], { type: "text/markdown" }));
  Object.assign(document.createElement("a"), { href: url, download: "experiences.md" }).click();
}

// Wide enough to read an experience beside the list. On anything narrower a row leads to the experience's own page.
const WIDE = window.matchMedia("(min-width: 1200px)");
const onWide = (changed: () => void) => {
  WIDE.addEventListener("change", changed);
  return () => WIDE.removeEventListener("change", changed);
};

export function ExperiencesPage() {
  const tags = useApi<{ experienceId: string; name: string }[]>("/api/experiences/tags").data ?? [];
  return (
    <Loaded query={useApi<ExperienceItem[]>("/api/experiences")}>
      {(items) => (
        <Library rows={items.map((e) => ({ ...e, tags: tags.filter((t) => t.experienceId === e.id).map((t) => t.name) }))} />
      )}
    </Loaded>
  );
}

// Typed text matches tag names, chips pick one tag exactly.
function Library({ rows }: { rows: Row[] }) {
  const wide = useSyncExternalStore(onWide, () => WIDE.matches);
  const picked = useSearchParams()[0].get("id");
  const [query, setQuery] = useState("");
  const [tag, setTag] = useState<string | null>(null);
  const save = useMutation({ mutationFn: download });
  const claims = (useApi<Claim[]>("/api/claims").data ?? []).filter((c) => c.status === "unconfirmed");

  const counts = new Map<string, number>();
  for (const r of rows) for (const t of r.tags) counts.set(t, (counts.get(t) ?? 0) + 1);
  const q = query.trim().toLowerCase();
  const matches = (t: string) => t === tag || (!!q && t.toLowerCase().includes(q));
  const shown = rows.filter(
    (r) => (!tag || r.tags.includes(tag)) && (!q || r.tags.some((t) => t.toLowerCase().includes(q))),
  );
  const current = wide ? (shown.find((r) => r.id === picked) ?? shown[0]) : undefined;

  return (
    <main className="library">
      <div>
        <PageHead
          title="경험"
          action={
            rows.length > 0 && (
              <div className="actions">
                <Link className="button secondary" to="/import">
                  <Icon name="tray" />
                  이력서에서 가져오기
                </Link>
                <Link className="button" to="/experiences/new">
                  <Icon name="plus" />
                  경험 추가
                </Link>
              </div>
            )
          }
        />
        <Todo numbers={claims.length} />
        {rows.length > 0 && (
          <div className="library-tools">
            <label className="search">
              <Icon name="search" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="키워드로 찾기"
                aria-label="키워드로 경험 찾기"
              />
            </label>
            {counts.size > 0 && <TagFilter total={rows.length} counts={counts} tag={tag} onPick={setTag} />}
          </div>
        )}
        {rows.length === 0 ? (
          <div className="empty">
            <h2>아직 경험이 없습니다.</h2>
            <p>이력서를 올리면 경험별로 나눠 드립니다. 직접 적어도 됩니다.</p>
            <div className="actions">
              <Link className="button" to="/import">
                <Icon name="tray" />
                이력서에서 가져오기
              </Link>
              <Link className="button secondary" to="/experiences/new">
                <Icon name="plus" />
                경험 추가
              </Link>
            </div>
          </div>
        ) : shown.length === 0 ? (
          <div className="empty">
            <h2>조건에 맞는 경험이 없습니다.</h2>
            <p>다른 키워드로 찾거나 전체를 눌러 보세요.</p>
          </div>
        ) : (
          <>
            <div className="library-columns" aria-hidden="true">
              <span>경험</span>
              <span>기간</span>
              <span>키워드</span>
            </div>
            <ul>
              {shown.map((r) => (
                <li key={r.id}>
                  <Link
                    className="library-row"
                    to={wide ? `?id=${r.id}` : `/experiences/${r.id}`}
                    replace={wide}
                    preventScrollReset={wide}
                    aria-current={r === current || undefined}
                  >
                    <span>
                      <b>{r.title}</b>
                      <small>{[r.organization, r.project].filter(Boolean).join(", ")}</small>
                    </span>
                    <span className="period">{period(r.startMonth, r.endMonth)}</span>
                    <Keywords names={r.tags} matches={matches} />
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}
        <div className="library-files">
          <Link className="quiet" to="/experiences/import">
            마크다운 가져오기
          </Link>
          {rows.length > 0 && (
            <button type="button" className="quiet" disabled={save.isPending} onClick={() => save.mutate()}>
              마크다운으로 받기
            </button>
          )}
        </div>
        <Failed error={save.error} />
      </div>
      {current && (
        <Detail key={current.id} item={current} numbers={claims.filter((c) => c.experienceId === current.id).map((c) => c.claim)} />
      )}
    </main>
  );
}

function Todo({ numbers }: { numbers: number }) {
  const latest = useApi<CoverLetter[]>("/api/cover-letters").data?.[0];
  const letter = latest?.completedAt ? undefined : latest;
  if (!numbers && !letter) return null;
  return (
    <ul className="todo" aria-label="할 일">
      {numbers > 0 && (
        <li>
          <Mark kind="bad" />
          <span>
            <strong>원문에 없는 수치 {numbers}개를 확인해 주세요.</strong> 확인하기 전에는 자소서에 쓰지 않습니다.
          </span>
          <Link to="/claims">
            수치 확인
            <Icon name="right" />
          </Link>
        </li>
      )}
      {letter && (
        <li>
          <Icon name="doc" />
          <span className="clamp">
            <strong>마치지 않은 자소서가 있습니다.</strong> {letter.question}
          </span>
          <Link to={`/cover-letters/${letter.id}`}>
            이어서 보기
            <Icon name="right" />
          </Link>
        </li>
      )}
    </ul>
  );
}

// Three are enough to tell the rows apart. The ones looked for come first.
function Keywords({ names, matches }: { names: string[]; matches: (name: string) => boolean }) {
  const sorted = names.toSorted((a, b) => Number(matches(b)) - Number(matches(a)));
  return (
    <span>
      {sorted.slice(0, 3).map((t, i) => (
        <Fragment key={t}>
          {i > 0 && ", "}
          {matches(t) ? <strong>{t}</strong> : t}
        </Fragment>
      ))}
      {names.length > 3 && ` 외 ${names.length - 3}`}
    </span>
  );
}

function TagFilter(props: {
  total: number;
  counts: Map<string, number>;
  tag: string | null;
  onPick: (tag: string | null) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const [overflows, setOverflows] = useState(false);
  const chips = useRef<HTMLDivElement>(null);

  // Collapsed chips show one line; offer the toggle only when they wrap past it.
  useEffect(() => {
    const el = chips.current!;
    const observer = new ResizeObserver(() => {
      const first = el.firstElementChild as HTMLElement | null;
      const last = el.lastElementChild as HTMLElement | null;
      setOverflows(!!first && !!last && last.offsetTop > first.offsetTop);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div className="tag-filter">
      <div ref={chips} id="tags" className={expanded ? "tags is-expanded" : "tags"} role="group" aria-label="키워드로 거르기">
        <button type="button" aria-pressed={props.tag === null} onClick={() => props.onPick(null)}>
          전체 <b>{props.total}</b>
        </button>
        {[...props.counts]
          .sort((a, b) => b[1] - a[1])
          .map(([t, n]) => (
            <button key={t} type="button" aria-pressed={props.tag === t} onClick={() => props.onPick(props.tag === t ? null : t)}>
              {t} <b>{n}</b>
            </button>
          ))}
      </div>
      {overflows && (
        <button className="quiet" type="button" aria-expanded={expanded} aria-controls="tags" onClick={() => setExpanded(!expanded)}>
          {expanded ? "접기" : "펼치기"}
        </button>
      )}
    </div>
  );
}

function Detail({ item, numbers }: { item: Row; numbers: string[] }) {
  const path = `/api/experiences/${item.id}`;
  const exp = useApi<Experience>(path).data;
  const stories = useApi<Story[]>(`${path}/stories`).data ?? [];
  const drafts = exp?.provenance.filter((p) => !p.confirmedAt).map((p) => p.field);
  const fields = (["role", "situation", "actions", "results"] as const).filter((f) => exp?.[f]);
  return (
    <aside className="detail" aria-label={item.title}>
      <div>
        <header>
          <h2>{item.title}</h2>
          <Link className="button secondary" to={`/experiences/${item.id}`}>
            수정
          </Link>
          {(item.organization || item.project) && <p>{[item.organization, item.project].filter(Boolean).join(", ")}</p>}
          <p>{period(item.startMonth, item.endMonth)}</p>
        </header>
        {exp && fields.length === 0 && <p>아직 적은 내용이 없습니다.</p>}
        <dl>
          {fields.map((f) => (
            <Fragment key={f}>
              <dt>
                {LABELS[f]}
                {drafts?.includes(f) && <span className="draft-badge">AI 초안</span>}
              </dt>
              <dd>
                <Marked text={exp![f]!} numbers={numbers} />
              </dd>
            </Fragment>
          ))}
        </dl>
        {numbers.length > 0 && (
          <p className="notice">
            <Mark kind="bad" />
            <span>
              원문에 없는 수치: <strong>{numbers.join(", ")}</strong>. <Link to="/claims">맞는지 확인하기</Link>
            </span>
          </p>
        )}
        {stories.length > 0 && (
          <section>
            <h3>스토리</h3>
            <ul className="links">
              {stories.map((s) => (
                <li key={s.id}>
                  <Link to={`/stories/${s.id}`}>{s.angle}</Link>
                </li>
              ))}
            </ul>
          </section>
        )}
        {item.tags.length > 0 && (
          <section>
            <h3>키워드</h3>
            <p>{item.tags.join(", ")}</p>
          </section>
        )}
      </div>
    </aside>
  );
}
