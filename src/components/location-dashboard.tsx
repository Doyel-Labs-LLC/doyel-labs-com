"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { AnalyticsPreset } from "@/lib/analytics-contract";
import { isLocationReport, type LocationReport, type LocationRow } from "@/lib/location-contract";

import { ExportCsv, Facets, groupViews, number, percent, RankedTable } from "./report-tools";

type State = { kind: "loading" | "paused" } | { kind: "error"; message: string } | { kind: "report"; report: LocationReport };
const failures: Record<string, string> = {
  disabled: "Location reads are disabled. Collection is configured separately.",
  unconfigured: "Location analytics is not configured. No counts were loaded.",
  unauthorized: "Sign in again to load location counts.",
  forbidden: "Location counts are restricted to the approved owner and production domain.",
  rate_limited: "Location refresh limit reached. Wait a minute and try again.",
};
const countries = new Intl.DisplayNames(["en"], { type: "region" });
const timestamp = (value: string) => new Intl.DateTimeFormat("en-US", {
  timeZone: "UTC", month: "short", day: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit",
}).format(new Date(value));
function label(row: LocationRow) {
  const country = row.country === "?" ? "Unknown country" : countries.of(row.country) ?? row.country;
  return [
    row.city === undefined ? null : row.city === "?" ? "Unknown city" : row.city,
    row.region === undefined ? null : row.region === "?" ? "Unknown region" : row.region,
    country,
  ].filter(Boolean).join(", ");
}

export function LocationDashboard({ initialPeriod }: { initialPeriod: AnalyticsPreset }) {
  const [preset, setPreset] = useState<AnalyticsPreset>(initialPeriod);
  const [state, setState] = useState<State>({ kind: "loading" });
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
      const response = await fetch(`/api/admin/analytics/locations/?period=${preset}`, {
        credentials: "same-origin", cache: "no-store", redirect: "error", signal: controller.signal,
        headers: { Accept: "application/json" },
      });
      if (!response.headers.get("Content-Type")?.includes("application/json")) throw new Error("Invalid response");
      const body: unknown = await response.json();
      if (active.current !== controller) return;
      if (response.ok && isLocationReport(body) && body.period === preset) setState({ kind: "report", report: body });
      else {
        const code = body && typeof body === "object" && "status" in body && typeof body.status === "string" ? body.status : "";
        setState({ kind: "error", message: Object.hasOwn(failures, code) ? failures[code] : "Location counts are unavailable. No counts were loaded." });
      }
    } catch {
      if (active.current === controller) setState({ kind: "error", message: "Location counts are unavailable. No counts were loaded." });
    } finally {
      clearTimeout(timeout);
    }
  }, [preset]);
  useEffect(() => {
    void load();
    function clear() {
      active.current?.abort();
      active.current = null;
      setState({ kind: "paused" });
    }
    function visibility() { if (document.visibilityState === "hidden") clear(); }
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("pagehide", clear);
    return () => {
      active.current?.abort();
      active.current = null;
      if (cooling.current) clearTimeout(cooling.current);
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("pagehide", clear);
    };
  }, [load]);
  const report = state.kind === "report" ? state.report : null;
  return (
    <section id="locations" aria-labelledby="locations-title" className="chapter">
      <div className="spread">
        <h2 id="locations-title" className="font-display">Approximate cities and regions</h2>
        <div className="controls">
          <div><label htmlFor="locations-period">Locations date range (UTC)</label>
            <select id="locations-period" value={preset} disabled={state.kind === "loading"}
              onChange={(event) => setPreset(event.target.value as AnalyticsPreset)}>
              <option value="24h">Last 24 hours</option><option value="7d">Last 7 days</option><option value="30d">Last 30 days</option>
            </select>
          </div>
          <button className="action" disabled={state.kind === "loading" || cooldown} onClick={() => void load()}>Refresh locations</button>
        </div>
      </div>
      <p className="note">First-party accepted pageviews, not unique visitors. This independent source can differ from Cloudflare estimates. VPNs and mobile networks can shift locations.</p>
      <div aria-live="polite">
        {state.kind === "loading" && <p>Loading location counts...</p>}
        {state.kind === "paused" && <p>Location counts cleared while this tab was away. Refresh to load again.</p>}
        {state.kind === "error" && <p>{state.message}</p>}
      </div>
      {report && <>
        <p className="note">{timestamp(report.from)} to {timestamp(report.to)} UTC. Current hour is partial.</p>
        {!report.collectionEnabled && <p>Collection is currently switched off. Previously retained counts may still appear.</p>}
        {report.status === "empty" && <p>No accepted location pageviews in this range. Disabled or blocked delivery can cause missing data.</p>}
        {report.cappedDays.length > 0 && <p className="selection">Daily cap reached: {report.cappedDays.join(", ")}. Counts may be partial.</p>}
        <Geography report={report} />
        <p className="note mt-4">{report.collectionStart ? `First accepted data: ${timestamp(report.collectionStart)} UTC.` : "Collection has not received any data yet."} New data only, no historical backfill. {report.acceptedHours} hours with data across all locations in this range.</p>
        <details><summary>Location coverage and retention</summary>
          <p className="note">Privacy preferences, outages and blocked beacons can reduce coverage. The daily cap is 5,000 page views UTC. Unknown locations count toward totals. Known city counts distinguish places with the same name in different regions.</p>
          <p className="note">Hourly aggregates are kept for about 31 days with hourly cleanup. Delayed cleanup can extend this period. Provider backups may retain deleted aggregates up to 30 additional days.</p>
        </details>
      </>}
    </section>
  );
}

const levels = ["cities", "regions", "countries"] as const;
function Geography({ report }: { report: LocationReport }) {
  const [country, setCountry] = useState("");
  const [region, setRegion] = useState("");
  const [city, setCity] = useState("");
  const places = report.places.rows.map(row => ({
    country: label({ country: row.country, pageViews: row.pageViews }),
    region: row.region === "?" ? "Unknown region" : row.region!,
    city: row.city === "?" ? "Unknown city" : row.city!,
    row,
  }));
  const inCountry = places.filter(p => !country || country === p.country);
  const inRegion = inCountry.filter(p => !region || region === p.region);
  const matches = inRegion.filter(p => !city || city === p.city);
  const filtered = !!(country || region || city);
  const views = filtered ? matches.reduce((sum, p) => sum + p.row.pageViews, 0) : report.pageViews;
  const unknown = filtered ? matches.reduce((sum, p) => sum + (p.row.city === "?" ? p.row.pageViews : 0), 0) : report.unknownCityViews;
  const cities = filtered ? matches.filter(p => p.row.city !== "?").length : report.cityCount;
  const countries = filtered ? new Set(matches.map(p => p.row.country).filter(c => c !== "?")).size : report.countryCount;
  function changeRegion(value: string) { setRegion(value); setCity(""); }
  function changeCountry(value: string) { setCountry(value); changeRegion(""); }
  return <>
    {places.length > 0 && <>
      <Facets filters={[
        { title: "Country", value: country, options: places.map(p => p.country), change: changeCountry },
        { title: "State or region", value: region, options: inCountry.map(p => p.region), change: changeRegion },
        { title: "City", value: city, options: inRegion.map(p => p.city), change: setCity },
      ]} reset={() => changeCountry("")} />
      <div className="spread">
        <p className="selection" aria-live="polite">{filtered
          ? `${number.format(views)} of ${number.format(report.pageViews)} accepted page views · ${percent(views, report.pageViews)}`
          : "All locations"} · Shares below use the selected views.</p>
        <ExportCsv name="locations" range={report} data={() => [
          ["Country", "State or region", "City", "Accepted page views", "Limited", "Capped days"],
          ...matches.map(p => [p.country, p.region, p.city, p.row.pageViews, report.places.limited, report.cappedDays.join(", ")]),
        ]} />
      </div>
    </>}
    {report.places.limited && <p>Filters and CSV cover the top 1,000 places only. Unfiltered totals cover all locations.</p>}
    <div className="metrics">
      {[["Accepted location pageviews", number.format(views)], ["Known cities", number.format(cities)],
        ["Known countries", number.format(countries)], ["Views with a city", percent(views - unknown, views)]].map(([title, value]) =>
          <section key={title}><h3>{title}</h3><strong>{value}</strong></section>)}
    </div>
    {report.status === "ready" && <div className="three">
      {levels.map(key => {
        const table = report.breakdowns[key];
        const rows = filtered ? groupViews(matches.map(({row}) => ({
          label: label({ ...row, city: key === "cities" ? row.city : undefined, region: key === "countries" ? undefined : row.region }),
          pageViews: row.pageViews,
        }))) : table.rows.map(row => ({ label: label(row), pageViews: row.pageViews }));
        return <RankedTable key={key} title={"Top " + key} total={views} limited={filtered ? rows.length > 20 : table.limited} rows={rows.slice(0,20)} />;
      })}
    </div>}
  </>;
}
