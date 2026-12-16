import { useId, useState } from "react";
import { analyticsCsv, type CsvRows } from "@/lib/analytics-csv";
import type { AnalyticsRow } from "@/lib/analytics-contract";

export const number = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
export function percent(count: number, total: number) {
  if (!total) return "—";
  const share = count / total * 100;
  if (share > 0 && share < 0.1) return "<0.1%";
  if (share < 100 && share > 99.9) return ">99.9%";
  return Number(share.toFixed(1)) + "%";
}

export function ExportCsv({ name, range, data }: {
  name: string; range: { from: string; to: string }; data: () => CsvRows;
}) {
  function download() {
    const [header, ...rows] = data();
    const csv = analyticsCsv([
      ["From UTC", "Through UTC", ...header],
      ...rows.map(row => [range.from, range.to, ...row]),
    ]);
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `doyel-${name}-${range.from.slice(0, 10)}-to-${range.to.slice(0, 10)}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return <button className="export" onClick={download} aria-label={`Download ${name} CSV`}>
    <svg aria-hidden="true" viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.6">
      <path d="M10 2v11m-5-5 5 5 5-5M3 13v4h14v-4" />
    </svg>CSV
  </button>;
}


export function Facets({ filters, reset }: {
  filters: { title: string; value: string; options: string[]; change: (value: string) => void }[];
  reset: () => void;
}) {
  const id = useId();
  return <div className="facets">
    {filters.map(({ title, value, options, change }, i) =>
      <div key={title}><label htmlFor={id + i}>{title}</label>
        <select id={id + i} value={value} onChange={e => change(e.target.value)}>
          <option value="">All</option>
          {[...new Set(options)].sort((a,b) => a.localeCompare(b)).map(option =>
            <option key={option} value={option}>{option}</option>)}
        </select>
      </div>)}
    <button className="action" disabled={!filters.some(f => f.value)} onClick={reset}>Reset filters</button>
  </div>;
}

export function groupViews(rows: AnalyticsRow[]) {
  const totals = new Map<string, number>();
  for (const row of rows) totals.set(row.label, (totals.get(row.label) ?? 0) + row.pageViews);
  return [...totals].map(([label, pageViews]) => ({ label, pageViews })).sort((a, b) => b.pageViews - a.pageViews);
}

export function RankedTable({ title, rows, limited, total }: {
  title: string; rows: AnalyticsRow[]; limited: boolean; total?: number;
}) {
  const [sort, setSort] = useState({ key: "pageViews", ascending: false });
  const base = total ?? rows.reduce((sum, row) => sum + row.pageViews, 0);
  const ordered = [...rows]
    .sort((a, b) => (sort.ascending ? 1 : -1) * (sort.key === "label"
      ? a.label.localeCompare(b.label) : a.pageViews - b.pageViews));
  function heading(key: string, text: string) {
    const current = key === sort.key;
    return <th scope="col" aria-sort={current ? sort.ascending ? "ascending" : "descending" : undefined}>
      <button onClick={() => setSort({ key, ascending: current ? !sort.ascending : key === "label" })}>
        {text} <span aria-hidden="true">{current ? sort.ascending ? "↑" : "↓" : "↕"}</span>
      </button>
    </th>;
  }
  return <section className="paper ranked">
    <h3 className="font-display">{title}</h3>
    <table>
      <caption className="sr-only">{title} by page views</caption>
      <thead><tr>{heading("label", total === undefined ? "Name" : "Location")}{heading("pageViews", "Views")}<th scope="col">Share</th></tr></thead>
      <tbody>{ordered.map(({ label, pageViews }) => (
        <tr key={label}>
          <th scope="row">{label}
            <div className="track" aria-hidden="true"><div style={{width: (base ? pageViews / base * 100 : 0) + "%"}} /></div>
          </th>
          <td>{number.format(pageViews)}</td><td>{percent(pageViews, base)}</td>
        </tr>
      ))}</tbody>
    </table>
    {!ordered.length && <p className="note">No rows reported.</p>}
    {limited && <p className="note">{total === undefined
      ? "Top results only. Group totals may be partial."
      : "Top 20 only. Totals include all locations."}</p>}
  </section>;
}
