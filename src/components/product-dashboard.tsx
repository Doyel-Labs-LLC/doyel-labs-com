"use client";

import { useEffect, useState } from "react";
import type { AnalyticsPreset } from "@/lib/analytics-contract";
import { isClickReport, type ClickReport } from "@/lib/product-clicks";
import { products } from "@/lib/products";

const number = new Intl.NumberFormat("en-US");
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
  return (
    <section aria-labelledby="product-title" className="mb-7 rounded-lg border border-line2 bg-surface p-5 sm:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="product-title" className="text-xl font-medium">Product clicks</h2>
        <span className="text-sm text-mute">{ranges[period]} · UTC</span>
      </div>
      <p className="mb-4 mt-2 text-sm text-mute">
        Outbound clicks from the product catalog, From the Lab and footer. Repeat clicks count separately.
      </p>
      <div aria-live="polite">
        {state === "loading" && <p>Loading product clicks…</p>}
        {state === "error" && <p>Product totals are unavailable. Refresh the dashboard or sign in again.</p>}
        {state === "limited" && <p>Product refresh limit reached. Try again in a minute.</p>}
        {report && <>
          {!report.collectionEnabled && <p>Click collection is off. Earlier counts may still appear.</p>}
          <table className="w-full text-left text-sm sm:text-base">
            <caption className="sr-only">Product clicks and share of recorded clicks</caption>
            <thead><tr className="border-b border-line2 text-sm text-mute">
              <th scope="col" className="py-2 font-medium">Product</th>
              <th scope="col" className="py-2 text-right font-medium">Clicks</th>
              <th scope="col" className="w-1/4 py-2 text-right font-medium">Share</th>
            </tr></thead>
            <tbody>{[...report.rows].sort((a, b) => b.clicks - a.clicks).map(row => {
              const share = total ? row.clicks / total * 100 : 0;
              return (
                <tr key={row.product} className="border-b border-line">
                  <th scope="row" className="py-3 pr-3 font-medium">
                    {products.find(p => p.key === row.product)?.name}
                    <div aria-hidden="true" className="mt-2 h-1.5 overflow-hidden rounded-full bg-line">
                      <div className="h-full rounded-full bg-accent" style={{ width: `${share}%` }} />
                    </div>
                  </th>
                  <td className="text-right tabular-nums">{number.format(row.clicks)}</td>
                  <td className="text-right tabular-nums text-mute">{total ? `${number.format(Math.round(share * 10) / 10)}%` : "—"}</td>
                </tr>
              );
            })}</tbody>
            <tfoot><tr><th scope="row" className="pt-3">Total</th>
              <td className="pt-3 text-right font-semibold tabular-nums">{number.format(total)}</td>
              <td className="pt-3 text-right">{total ? "100%" : "—"}</td>
            </tr></tfoot>
          </table>
          {total === 0 && <p className="mt-3">No clicks recorded for this period.</p>}
          {report.rows.some(r => r.capped) && <p className="mt-3">An hourly limit was reached. Some clicks may be missing.</p>}
        </>}
      </div>
      <p className="mt-4 text-sm text-mute">Tracking began Dec 16, 2026 (UTC). Privacy settings can block some counts. Clicks are separate from city data.</p>
    </section>
  );
}
