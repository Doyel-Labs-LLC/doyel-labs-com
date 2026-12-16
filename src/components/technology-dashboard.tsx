import { useState } from "react";
import type { AnalyticsReport } from "@/lib/analytics-contract";
import { ExportCsv, Facets, groupViews, number, percent, RankedTable } from "./report-tools";

const fields = [["device", "Device", "Devices"], ["os", "Operating system", "Operating systems"], ["browser", "Browser", "Browsers"]] as const;
const empty = { device: "", os: "", browser: "" };

export function TechnologyDashboard({ report }: { report: AnalyticsReport }) {
  const [selection, setSelection] = useState(empty);
  const { rows, limited } = report.technology;
  const matches = rows.filter(row => fields.every(([key]) => !selection[key] || row[key] === selection[key]));
  const total = rows.reduce((sum, row) => sum + row.pageViews, 0);
  const views = matches.reduce((sum, row) => sum + row.pageViews, 0);
  const visits = matches.reduce((sum, row) => sum + row.visits, 0);
  return <section id="technology" className="chapter" aria-labelledby="tech-title">
    <div className="spread">
      <h2 id="tech-title" className="font-display">Devices &amp; software</h2>
      {!!matches.length && <ExportCsv name="technology" range={report} data={() => [
        ["Device", "Operating system", "Browser", "Page views", "Visits", "Sampled", "Limited"],
        ...matches.map(r => [r.device, r.os, r.browser, r.pageViews, r.visits, report.sampled, limited]),
      ]} />}
    </div>
    <p className="note">Combine filters to explore Cloudflare traffic here. The site overview, locations and product clicks stay independent.</p>
    <Facets filters={fields.map(([key, title]) => ({
      title, value: selection[key], options: rows.map(r => r[key]),
      change: value => setSelection({ ...selection, [key]: value }),
    }))} reset={() => setSelection(empty)} />
    <p className="selection" aria-live="polite">
      {matches.length ? `${number.format(views)} page views · ${number.format(visits)} visits · ${percent(views, total)} of reported device views` :
        "No reported traffic matches this combination."}
    </p>
    {limited && <p className="note">Filters and exports cover the top 200 device, OS and browser combinations only.</p>}
    {matches.length > 0 && <div className="three">
      {fields.map(([key, , title]) => <RankedTable key={key} title={title} limited={false}
        rows={groupViews(matches.map(row => ({ label: row[key], pageViews: row.pageViews })))} />)}
    </div>}
  </section>;
}
