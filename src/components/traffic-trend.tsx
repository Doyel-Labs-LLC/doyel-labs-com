import { useState } from "react";
import type { AnalyticsReport } from "@/lib/analytics-contract";
import { ExportCsv, number } from "./report-tools";

const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });
export function intervalLabel(time: string, hourly: boolean) {
  const date = new Date(time).toLocaleDateString("en-US", { timeZone: "UTC", month: "short", day: "numeric" });
  return hourly ? date + " · " + time.slice(11, 16) : date;
}

export function TrafficTrend({ report }: { report: AnalyticsReport }) {
  const hourly = report.granularity === "hour";
  const step = hourly ? 3600000 : 86400000;
  const start = Date.parse(report.from);
  const count = Math.max(1, Math.min(30, Math.ceil((Date.parse(report.to) - start) / step)));
  const points = new Map(report.trend.map(row => [Date.parse(row.time), row]));
  const slots = Array.from({ length: count }, (_, i) => {
    const t = start + i * step;
    return { time: new Date(t).toISOString(), row: points.get(t) };
  });
  const [index, setIndex] = useState(() => slots.reduce((last, slot, i) => slot.row ? i : last, 0));
  const active = slots[index];
  const peak = Math.max(1, ...report.trend.flatMap(row => [row.pageViews, row.visits]));
  const unit = 10 ** Math.max(0, Math.floor(Math.log10(peak / 4)));
  const max = 4 * unit * Math.ceil(peak / (4 * unit));
  const describe = ({ time, row }: typeof active) => intervalLabel(time, hourly) + " UTC · " +
    (row ? number.format(row.pageViews) + " views · " + number.format(row.visits) + " visits" : "No report");
  return <section className="paper trend" aria-labelledby="traffic-title">
    <div className="spread">
      <h2 className="font-display" id="traffic-title">{hourly ? "Hourly" : "Daily"} trend</h2>
      <ExportCsv name="traffic" range={report} data={() => [
        ["Source", "Sampled", "Interval", "Start UTC", "Page views", "Visits"],
        ["Cloudflare", report.sampled, "Total", report.from, report.pageViews, report.visits],
        ...slots.map(({ time, row }) => ["Cloudflare", report.sampled, report.granularity, time, row?.pageViews ?? "", row?.visits ?? ""]),
      ]} />
    </div>
    <div className="legend"><span>Page views</span><span>Visits</span></div>
    <div className="plot">
      {[4,3,2,1,0].map(tick => <div className="gridline" aria-hidden="true" key={tick} style={{ bottom: tick * 25 + "%" }}>
        <span>{compact.format(max * tick / 4)}</span>
      </div>)}
      {slots.map((slot, i) => (
        <button type="button" key={slot.time} aria-label={describe(slot)} aria-pressed={index === i}
          className={slot.row ? "slot" : "slot gap-slot"}
          onFocus={() => setIndex(i)} onPointerEnter={() => setIndex(i)} onClick={() => setIndex(i)}>
          {slot.row && [slot.row.pageViews, slot.row.visits].map((value, k) => (
            <span key={k} style={{height: value / max * 100 + "%", minHeight: value ? 2 : 0}} />
          ))}
          {(i % Math.ceil((count - 1) / 3 || 1) === 0 && i < count - 2 || i === count - 1) &&
            <small aria-hidden="true">{hourly ? slot.time.slice(11,16) : intervalLabel(slot.time, false)}</small>}
        </button>
      ))}
    </div>
    <p className="readout">{describe(active)}</p>
    <p className="note">Select a column for detail. Stripes mark intervals with no report.</p>
    <details>
      <summary>View trend values</summary>
      <table>
        <caption className="sr-only">Reported time buckets in UTC. Missing buckets are not filled with zeros.</caption>
        <thead><tr><th scope="col">UTC</th><th scope="col">Views</th><th scope="col">Visits</th></tr></thead>
        <tbody>{report.trend.map(row => (
          <tr key={row.time}><th scope="row">{intervalLabel(row.time, hourly)}</th>
            <td>{number.format(row.pageViews)}</td><td>{number.format(row.visits)}</td></tr>
        ))}</tbody>
      </table>
    </details>
  </section>;
}
