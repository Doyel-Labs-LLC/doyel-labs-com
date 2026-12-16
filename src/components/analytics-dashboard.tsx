"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { AnalyticsFailureCode, AnalyticsPreset, AnalyticsReport, BreakdownKey } from "@/lib/analytics-contract";
import { isAnalyticsReport } from "@/lib/analytics-contract";
import { TrafficTrend, intervalLabel } from "./traffic-trend";
import { TechnologyDashboard } from "./technology-dashboard";
import { ExportCsv, number, RankedTable } from "./report-tools";
import { ReplayDashboard } from "./replay-dashboard";
import { ProductDashboard } from "./product-dashboard";
import { LocationDashboard } from "./location-dashboard";

type State =
  | { kind: "loading" }
  | { kind: "paused" }
  | { kind: "error"; code: AnalyticsFailureCode }
  | { kind: "report"; report: AnalyticsReport };

const messages: Record<AnalyticsFailureCode, { title: string; detail: string }> = {
  disabled: { title: "Dashboard reads are disabled", detail: "Visitor collection is configured separately. No metrics were loaded." },
  unconfigured: { title: "Setup is incomplete", detail: "The required production configuration must be verified before analytics can load." },
  unauthorized: { title: "Sign in again", detail: "Your Access session is missing or expired." },
  forbidden: { title: "Access denied", detail: "This dashboard is restricted to its approved owner and production domain." },
  invalid_request: { title: "Choose a date preset", detail: "Select one of the available date ranges and try again." },
  rate_limited: { title: "Refresh limit reached", detail: "Wait a minute before trying again." },
  unavailable: { title: "Analytics is unavailable", detail: "No metrics were loaded. Try again later." },
  schema_unavailable: { title: "Provider setup needs review", detail: "The required analytics contract could not be verified. No metrics were loaded." },
  not_found: { title: "Analytics was not found", detail: "The private API may not be deployed yet." },
};
const sections: Array<[BreakdownKey, string]> = [
  ["paths", "Popular pages"], ["referrers", "Referral hosts"], ["countries", "Countries"],
];

const timestamp = (value: string) => new Intl.DateTimeFormat("en-US", {
  timeZone: "UTC", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit",
}).format(new Date(value));
export function AnalyticsDashboard() {
  const [preset, setPreset] = useState<AnalyticsPreset>("7d");
  const [state, setState] = useState<State>({ kind: "loading" });
  const [revision, setRevision] = useState(0);
  const [cooldown, setCooldown] = useState(false);
  const active = useRef<AbortController | null>(null);
  const cooling = useRef<ReturnType<typeof setTimeout> | null>(null);

  const load = useCallback(async () => {
    active.current?.abort();
    const controller = new AbortController();
    active.current = controller;
    setState({ kind: "loading" });
    setCooldown(true);
    if (cooling.current) clearTimeout(cooling.current);
    cooling.current = setTimeout(() => setCooldown(false), 10000);
    const timeout = setTimeout(() => controller.abort(), 15000);
    try {
      const response = await fetch(`/api/admin/analytics/?period=${preset}`, {
        credentials: "same-origin", cache: "no-store", redirect: "error", signal: controller.signal,
        headers: { Accept: "application/json" },
      });
      if (!response.headers.get("Content-Type")?.includes("application/json")) throw new Error("Invalid response");
      const body: unknown = await response.json();
      if (active.current !== controller) return;
      if (response.ok && isAnalyticsReport(body)) {
        setState({ kind: "report", report: body });
      } else {
        const code = body && typeof body === "object" && "status" in body &&
          typeof body.status === "string" && Object.hasOwn(messages, body.status)
          ? body.status as AnalyticsFailureCode : "unavailable";
        setState({ kind: "error", code });
      }
    } catch {
      if (active.current === controller) setState({ kind: "error", code: "unavailable" });
    } finally {
      clearTimeout(timeout);
    }
  }, [preset]);

  useEffect(() => {
    void load();
    function clear() {
      if (document.visibilityState !== "hidden") return;
      active.current?.abort();
      active.current = null;
      setState({ kind: "paused" });
    }
    function pageHide() {
      active.current?.abort();
      active.current = null;
      setState({ kind: "paused" });
    }
    document.addEventListener("visibilitychange", clear);
    window.addEventListener("pagehide", pageHide);
    return () => {
      active.current?.abort();
      active.current = null;
      if (cooling.current) clearTimeout(cooling.current);
      document.removeEventListener("visibilitychange", clear);
      window.removeEventListener("pagehide", pageHide);
    };
  }, [load]);

  const report = state.kind === "report" ? state.report : null;
  const error = state.kind === "error" ? messages[state.code] : null;
  const ready = report?.status === "ready" ? report : null;
  const best = ready?.trend.slice().sort((a,b) => b.pageViews - a.pageViews)[0];
  const loading = state.kind === "loading";
  return (
    <main id="main" className="reports">
      <header>
        <div className="wrap">
          <div className="spread brandline">
            <div className="flex items-center gap-3">
              <span aria-hidden="true" className="mark"><i/><i/><i/><i/></span>
              <span className="wordmark">Doyel Labs</span><span className="owner">Private</span>
            </div>
            <a href="/cdn-cgi/access/logout">Sign out</a>
          </div>
          <div className="spread mast">
            <h1 className="font-display">Website <em>analytics</em></h1>
            <div className="controls">
              <div><label htmlFor="analytics-period">Date range (UTC)</label>
                <select id="analytics-period" value={preset} disabled={loading}
                  onChange={event => setPreset(event.target.value as AnalyticsPreset)}>
                  <option value="24h">Last 24 hours</option>
                  <option value="7d">Last 7 days</option>
                  <option value="30d">Last 30 days</option>
                </select>
              </div>
              <button className="action" disabled={loading || cooldown}
                onClick={() => { setRevision(value => value + 1); void load(); }}>
                {loading ? "Loading..." : "Refresh all"}
              </button>
            </div>
          </div>
          <nav aria-label="Report sections">
            <a href="#overview">Overview</a>
            {state.kind !== "paused" && <a href="#products">Products</a>}
            {ready && <><a href="#technology">Devices &amp; OS</a><a href="#audience">Traffic sources</a></>}
            <a href="#locations">Locations</a>
            {state.kind !== "paused" && <a href="#replays">Replays</a>}
          </nav>
        </div>
      </header>
      <div className="wrap" id="overview">
        <div role="status" aria-live="polite" aria-atomic="true" className="statusline spread">
          {loading && "Loading aggregate analytics..."}
          {state.kind === "paused" && "Metrics cleared while this tab was away. Refresh to load again."}
          {error && <div><h2>{error.title}</h2><p>{error.detail}</p></div>}
          {state.kind === "error" && state.code === "unauthorized" && (
            <a href="/admin/analytics/" className="text-accent underline">Reload and sign in</a>
          )}
          {report && <><b>{timestamp(report.from)} – {timestamp(report.to)} UTC</b>
            <span>Updated {timestamp(report.updatedAt)} UTC · Current {report.granularity} is partial</span></>}
        </div>
        {report?.status === "empty" && (
          <section className="paper mb-5">
            <h2 className="font-display">No reported activity</h2>
            <p className="note">The provider returned no page views for this range. This does not prove nobody visited. Collection, delivery or reporting delays can affect results.</p>
          </section>
        )}
        {ready && <>
          <div className="metrics">
            {[
              ["Page views", number.format(ready.pageViews), "Including repeat views"],
              ["Visits", number.format(ready.visits), "Direct or external arrivals"],
              ["Views per visit", ready.visits ? (ready.pageViews / ready.visits).toFixed(2) : "—", "Page views ÷ visits"],
              ["Peak " + ready.granularity, best ? number.format(best.pageViews) : "—",
                best ? "Views · " + intervalLabel(best.time, ready.granularity === "hour") + " UTC" : "No intervals reported"],
            ].map(([title, value, description]) => <section key={title}>
              <h2>{title}</h2><strong>{value}</strong><p className="note">{description}</p>
            </section>)}
          </div>
          <p className="note mb-5">{ready.sampled
            ? "Sampled estimates. Counts are scaled by Cloudflare. Totals and breakdowns can differ."
            : "Cloudflare Web Analytics · No sampling reported. Blocked beacons can reduce counts."}</p>
        </>}
        <div className={ready ? "pair" : ""}>
          {ready && <TrafficTrend report={ready} />}
          {state.kind !== "paused" && <ProductDashboard key={`${preset}-${revision}`} period={preset} />}
        </div>
        {ready && <>
          <TechnologyDashboard report={ready} />
          <section id="audience" className="chapter">
            <div className="spread">
              <h2 className="font-display">Pages &amp; traffic sources</h2>
              <ExportCsv name="sources" range={ready} data={() => [
                ["Category", "Name", "Page views", "Sampled", "Limited"],
                ...sections.flatMap(([key,title]) => ready.breakdowns[key].rows.map(row =>
                  [title, row.label, row.pageViews, ready.sampled, ready.breakdowns[key].limited])),
              ]} />
            </div>
            <p className="note mb-4">Cloudflare · Share is calculated within the displayed rows of each table. Select a column heading to sort.</p>
            <div className="three">
              {sections.map(([key, title]) => <RankedTable key={key} title={title} {...ready.breakdowns[key]} />)}
            </div>
          </section>
        </>}
        <LocationDashboard key={`geo-${preset}-${revision}`} initialPeriod={preset} />
        {state.kind !== "paused" && <ReplayDashboard key={`replay-${preset}-${revision}`} period={preset} />}
        <footer>
          <div className="spread"><h2 className="font-display">Reading the numbers</h2><a href="#main">Back to top ↑</a></div>
          <p>Visits count direct or external arrivals. One person can visit several times. Traffic, product clicks and location counts come from separate measurements and cannot be matched to individuals.</p>
          <p>Reports clear when you leave this tab. Refresh manually to reload. CSV files contain aggregate counts and remain on your device after sign-out.</p>
        </footer>
      </div>
    </main>
  );
}
