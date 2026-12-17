"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";

type Row = {
  id: string;
  title: string;
  organization: string | null;
  project: string | null;
  startMonth: string | null;
  endMonth: string | null;
  tags: string[];
};

// Experience list filtered by keyword/tag: typed text matches tag names, chips pick one tag exactly.
export default function ExperienceList({ rows }: { rows: Row[] }) {
  const [query, setQuery] = useState("");
  const [tag, setTag] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [overflows, setOverflows] = useState(false);
  const chipsRef = useRef<HTMLDivElement>(null);

  // Collapsed chips show one line; offer the toggle only when they wrap past it.
  useEffect(() => {
    const el = chipsRef.current;
    if (!el) return;
    const observer = new ResizeObserver(() => {
      const first = el.firstElementChild as HTMLElement | null;
      const last = el.lastElementChild as HTMLElement | null;
      setOverflows(!!first && !!last && last.offsetTop > first.offsetTop);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const counts = new Map<string, number>();
  for (const r of rows) for (const t of r.tags) counts.set(t, (counts.get(t) ?? 0) + 1);
  const allTags = [...counts.keys()].sort((a, b) => counts.get(b)! - counts.get(a)!);

  const q = query.trim().toLowerCase();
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
        <Link className="quiet-link" href="/import">
          이력서에서 가져오기
        </Link>
        <Link className="quiet-link" href="/claims">
          수치 확인 ↗
        </Link>
      </div>
      {allTags.length > 0 && (
        <div className="tag-filter-wrap">
          <div
            ref={chipsRef}
            id="tag-filter"
            className={expanded ? "tag-filter is-expanded" : "tag-filter"}
            aria-label="태그 필터"
          >
            {allTags.map((t) => (
              <button key={t} type="button" aria-pressed={tag === t} onClick={() => setTag(tag === t ? null : t)}>
                {t} <small>{counts.get(t)}</small>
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
      )}
      {rows.length === 0 ? (
        <div className="v2empty">
          <b>아직 경험이 없습니다.</b>
          <p>이력서를 가져오거나 경험을 직접 추가해 시작하세요.</p>
          <Link href="/import">경력 가져오기 →</Link>
        </div>
      ) : shown.length === 0 ? (
        <div className="v2empty">
          <b>조건에 맞는 경험이 없습니다.</b>
          <p>다른 키워드로 검색하거나 태그 선택을 해제해 보세요.</p>
        </div>
      ) : (
        <div className="v2cards">
          {shown.map((r) => (
            <Link className="library-row" key={r.id} href={`/experiences/${r.id}`}>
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
                      <em key={t} className={t === tag || (q && t.toLowerCase().includes(q)) ? "is-match" : ""}>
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
