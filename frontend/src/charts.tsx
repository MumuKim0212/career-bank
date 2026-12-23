import type { ReactNode } from "react";

export type Bar = { name: string; value: number; text: string; detail?: ReactNode };

const width = (value: number, max: number) => `${max > 0 ? (value / max) * 100 : 0}%`;

// One bar per day. `total` is the sentence that stands in for the picture; every value is in the table below it.
export function DayBars({ title, total, days }: { title: string; total: string; days: Bar[] }) {
  const max = Math.max(...days.map((d) => d.value));
  return (
    <section className="card">
      <h2>{title}</h2>
      <p>{total}</p>
      <div className="day-bars" role="img" aria-label={`${title}, 최근 ${days.length}일. ${total}`}>
        {days.map((d) => (
          <span key={d.name} title={`${d.name} · ${d.text}`}>
            <i style={{ height: width(d.value, max) }} />
          </span>
        ))}
      </div>
      <div className="day-range">
        <span>{days[0]?.name}</span>
        <span>{days.at(-1)?.name}</span>
      </div>
      <details className="day-values">
        <summary>날짜별 값 보기</summary>
        <Table head={["날짜", "값"]} numeric={[1]} rows={days.toReversed().map((d) => ({ key: d.name, cells: [d.name, d.text] }))} />
      </details>
    </section>
  );
}

// `max` fixes the full width, for example 1 for rates; without it the longest bar is full.
export function ItemBars({ title, items, max, empty }: { title: string; items: Bar[]; max?: number; empty: string }) {
  const full = max ?? Math.max(...items.map((i) => i.value));
  return (
    <section className="card">
      <h2>{title}</h2>
      {items.length === 0 && <p>{empty}</p>}
      <ul className="plain-list item-bars">
        {items.map((i) => (
          <li key={i.name}>
            <div>
              <b>{i.name}</b>
              <span>{i.text}</span>
            </div>
            <i style={{ width: width(i.value, full) }} />
            {i.detail && <small>{i.detail}</small>}
          </li>
        ))}
      </ul>
    </section>
  );
}

export function Table(props: { head: string[]; rows: { key: string; cells: ReactNode[] }[]; numeric?: number[] }) {
  const align = (i: number) => (props.numeric?.includes(i) ? "is-number" : undefined);
  return (
    <div className="table-scroll">
      <table>
        <thead>
          <tr>
            {props.head.map((h, i) => (
              <th key={h} scope="col" className={align(i)}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {props.rows.map((r) => (
            <tr key={r.key}>
              {r.cells.map((c, i) => (
                <td key={props.head[i]} className={align(i)}>
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
