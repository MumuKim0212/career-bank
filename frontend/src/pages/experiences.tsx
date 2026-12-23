import { useMutation } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { type ExperienceField, type ExperienceItem, api, useApi } from "../api";
import { toMarkdown } from "../markdown";
import { Failed, Loaded, PageHead } from "../ui";

type Row = ExperienceItem & { tags: string[] };

async function download() {
  const text = toMarkdown(await api<Record<ExperienceField, string | null>[]>("/api/experiences/export"));
  const url = URL.createObjectURL(new Blob([text], { type: "text/markdown" }));
  Object.assign(document.createElement("a"), { href: url, download: "experiences.md" }).click();
}

export function ExperiencesPage() {
  const tags = useApi<{ experienceId: string; name: string }[]>("/api/experiences/tags").data ?? [];
  return (
    <Loaded query={useApi<ExperienceItem[]>("/api/experiences")}>
      {(items) => (
        <main>
          <PageHead
            title="경험"
            action={
              <Link className="v2primary link-button" to="/experiences/new">
                + 경험 추가
              </Link>
            }
          >
            직접 한 일과 근거를 기록하고, 지원할 때 다시 활용하세요.
          </PageHead>
          <div className="library-summary">
            <div>
              <b>{items.length}</b>
              <span>저장한 경험</span>
            </div>
          </div>
          <ExperienceList
            rows={items.map((e) => ({ ...e, tags: tags.filter((t) => t.experienceId === e.id).map((t) => t.name) }))}
          />
        </main>
      )}
    </Loaded>
  );
}

// Typed text matches tag names, chips pick one tag exactly.
function ExperienceList({ rows }: { rows: Row[] }) {
  const [query, setQuery] = useState("");
  const [tag, setTag] = useState<string | null>(null);
  const save = useMutation({ mutationFn: download });

  const counts = new Map<string, number>();
  for (const r of rows) for (const t of r.tags) counts.set(t, (counts.get(t) ?? 0) + 1);
  const q = query.trim().toLowerCase();
  const matches = (t: string) => t === tag || (!!q && t.toLowerCase().includes(q));
  const shown = rows.filter(
    (r) => (!tag || r.tags.includes(tag)) && (!q || r.tags.some((t) => t.toLowerCase().includes(q))),
  );

  return (
    <>
      <div className="v2toolbar">
        <label className="v2search">
          <span aria-hidden="true">⌕</span>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="키워드·태그로 검색"
            aria-label="키워드·태그로 경험 검색"
          />
        </label>
        <Link className="quiet-link" to="/import">
          이력서에서 가져오기
        </Link>
        <Link className="quiet-link" to="/experiences/import">
          마크다운 가져오기
        </Link>
        {rows.length > 0 && (
          <button type="button" className="quiet-link" disabled={save.isPending} onClick={() => save.mutate()}>
            마크다운으로 받기
          </button>
        )}
        <Link className="quiet-link" to="/claims">
          수치 확인 ↗
        </Link>
      </div>
      <Failed error={save.error} />
      {counts.size > 0 && <TagFilter counts={counts} tag={tag} onPick={setTag} />}
      {rows.length === 0 ? (
        <div className="v2empty">
          <b>아직 경험이 없습니다.</b>
          <p>이력서를 가져오거나 경험을 직접 추가해 시작하세요.</p>
          <Link to="/import">경력 가져오기 →</Link>
        </div>
      ) : shown.length === 0 ? (
        <div className="v2empty">
          <b>조건에 맞는 경험이 없습니다.</b>
          <p>다른 키워드로 검색하거나 태그 선택을 해제해 보세요.</p>
        </div>
      ) : (
        <div className="v2cards">
          {shown.map((r) => (
            <Link className="library-row" key={r.id} to={`/experiences/${r.id}`}>
              <span className="library-date">{r.startMonth ?? "기간 미입력"}</span>
              <div>
                <b>{r.title}</b>
                <small>
                  {[r.project, r.organization, r.startMonth || r.endMonth ? `${r.startMonth ?? ""}—${r.endMonth ?? ""}` : null]
                    .filter(Boolean)
                    .join(" · ")}
                </small>
                {r.tags.length > 0 && (
                  <span className="library-tags">
                    {r.tags.map((t) => (
                      <em key={t} className={matches(t) ? "is-match" : ""}>
                        {t}
                      </em>
                    ))}
                  </span>
                )}
              </div>
              <span className="row-arrow">↗</span>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}

function TagFilter(props: { counts: Map<string, number>; tag: string | null; onPick: (tag: string | null) => void }) {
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
    <div className="tag-filter-wrap">
      <div
        ref={chips}
        id="tag-filter"
        className={expanded ? "tag-filter is-expanded" : "tag-filter"}
        role="group"
        aria-label="태그 필터"
      >
        {[...props.counts]
          .sort((a, b) => b[1] - a[1])
          .map(([t, n]) => (
            <button key={t} type="button" aria-pressed={props.tag === t} onClick={() => props.onPick(props.tag === t ? null : t)}>
              {t} <small>{n}</small>
            </button>
          ))}
      </div>
      {overflows && (
        <button
          className="tag-toggle"
          type="button"
          aria-expanded={expanded}
          aria-controls="tag-filter"
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? "접기 ▴" : "펼치기 ▾"}
        </button>
      )}
    </div>
  );
}
