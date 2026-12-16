"use client";

import { useEffect, useState } from "react";
import type { AnalyticsPreset } from "@/lib/analytics-contract";
import { isClickReport, type ClickReport } from "@/lib/product-clicks";
import { products } from "@/lib/products";

import { ExportCsv, number, percent } from "./report-tools";
import { ProductPlaces } from "./product-places";
import { intervalLabel } from "./traffic-trend";

const productName = (key: string) => products.find(p => p.key === key)!.name;
const ranges = { "24h": "Last 24 hours", "7d": "Last 7 days", "30d": "Last 30 days" };

// The parent remounts this panel on refresh and period changes, and removes it
// on page hide. Its request is independent of the Web Analytics provider.
export function ProductDashboard({ period }: { period: AnalyticsPreset }) {
  const [state, setState] = useState<"loading" | "error" | "limited" | ClickReport>("loading");
  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    const timeout = setTimeout(() => controller.abort(), 15000);
    async function load() {
      try {
        const response = await fetch(`/api/admin/analytics/products/?period=${period}`, {
          credentials: "same-origin", cache: "no-store", redirect: "error", signal: controller.signal,
          headers: { Accept: "application/json" },
        });
        if (!response.ok || !response.headers.get("Content-Type")?.includes("application/json")) {
          if (active) setState(response.status === 429 ? "limited" : "error");
          return;
        }
        const body: unknown = await response.json();
        if (active) setState(isClickReport(body, period) ? body : "error");
      } catch {
        if (active) setState("error");
      } finally {
        clearTimeout(timeout);
      }
    }
    void load();
    return () => {
      active = false;
      controller.abort();
      clearTimeout(timeout);
    };
  }, [period]);

  const report = typeof state === "object" ? state : null;
  const total = report?.rows.reduce((sum, row) => sum + row.clicks, 0) ?? 0;
  return (<>
    <section id="products" aria-labelledby="product-title" className="paper clicks">
      <div className="spread">
        <h2 id="product-title" className="font-display">Product clicks</h2>
        {report && <ExportCsv name="products" range={report} data={() => [
          ["Product", "Interval", "Start UTC", "Clicks", "Hourly limit reached in period"],
          ...report.rows.flatMap(r => [
            [productName(r.product), "Total", report.from, r.clicks, r.capped],
            ...r.trend.map(point => [productName(r.product), period === "24h" ? "hour" : "day", point.time, point.clicks, r.capped]),
          ]),
        ]} />}
      </div>
      <p className="note">{ranges[period]} · Outbound links · Repeat clicks count</p>
      <div aria-live="polite">
        {state === "loading" && <p>Loading product clicks…</p>}
        {state === "error" && <p>Product totals are unavailable. Refresh the dashboard or sign in again.</p>}
        {state === "limited" && <p>Product refresh limit reached. Try again in a minute.</p>}
        {report && <>
          {!report.collectionEnabled && <p>Click collection is off. Earlier counts may still appear.</p>}
          <table>
            <caption className="sr-only">Product clicks and share of recorded clicks</caption>
            <thead><tr><th scope="col">Product</th><th scope="col">Clicks</th><th scope="col">Share</th></tr></thead>
            <tbody>{[...report.rows].sort((a,b) => b.clicks - a.clicks).map(row => (
              <tr key={row.product}>
                <th scope="row">{productName(row.product)}
                  <div aria-hidden="true" className="track"><div style={{width: (total ? row.clicks / total * 100 : 0) + "%"}} /></div>
                </th>
                <td>{number.format(row.clicks)}</td>
                <td>{percent(row.clicks, total)}</td>
              </tr>
            ))}</tbody>
            <tfoot><tr><th scope="row">Total</th><td>{number.format(total)}</td><td>{total ? "100%" : "—"}</td></tr></tfoot>
          </table>
          {!total && <p className="note">No clicks recorded for this period.</p>}
          {report.rows.some(r => r.capped) && <p>An hourly limit was reached. Some clicks may be missing.</p>}
        </>}
      </div>
      {report && total > 0 && <details>
        <summary>View clicks by {period === "24h" ? "hour" : "day"}</summary>
        <table><thead><tr><th scope="col">UTC</th><th scope="col">Product</th><th scope="col">Clicks</th></tr></thead>
          <tbody>{report.rows.flatMap(row => row.trend.map(point => ({ ...point, product: row.product })))
            .sort((a,b) => b.time.localeCompare(a.time)).map(point =>
              <tr key={point.time + point.product}><th scope="row">{intervalLabel(point.time, period === "24h")}</th>
                <td>{productName(point.product)}</td><td>{number.format(point.clicks)}</td></tr>)}</tbody>
        </table>
      </details>}
      <p className="note">Since Dec 16, 2026 UTC · Catalog, updates and footer. Privacy settings can block clicks.</p>
    </section>
    {report && <ProductPlaces report={report} />}
  </>);
}
