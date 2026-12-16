import { useState } from "react";
import type { ClickReport, ProductKey } from "@/lib/product-clicks";
import { products } from "@/lib/products";
import { ExportCsv, Facets, number } from "./report-tools";

const countries = new Intl.DisplayNames(["en"], { type: "region" });
const empty = { country: "", region: "", city: "", product: "" };
type Group = { label: string; key: string; total: number; counts: Map<ProductKey, number> };

export function ProductPlaces({ report }: { report: ClickReport }) {
  const [filters, setFilters] = useState(empty);
  const [byState, setByState] = useState(false);
  const [limit, setLimit] = useState(12);
  const { country, region, city, product } = filters;
  function apply(next: typeof filters) {
    setFilters(next);
    setLimit(12);
  }
  const places = report.places.rows.map(r => ({
    country: r.country === "?" ? "Unknown country" : countries.of(r.country) ?? r.country,
    region: r.region === "?" ? "Unknown region" : r.region,
    city: r.city === "?" ? "Unknown city" : r.city,
    key: r.product, product: products.find(p => p.key === r.product)!.name, clicks: r.clicks,
  }));
  const inCountry = places.filter(p => !country || p.country === country);
  const inRegion = inCountry.filter(p => !region || p.region === region);
  const matches = inRegion.filter(p => (!city || p.city === city) && (!product || p.product === product));
  const columns = products.filter(p => !product || product === p.name);
  const totals = new Map<ProductKey, number>();
  const groups = new Map<string, Group>();
  let count = 0;
  for (const p of matches) {
    const names = byState ? [p.region, p.country] : [p.city, p.region, p.country];
    const id = JSON.stringify(names);
    const group = groups.get(id) ?? { key: id, label: names.join(", "), total: 0, counts: new Map<ProductKey, number>() };
    group.total += p.clicks;
    group.counts.set(p.key, (group.counts.get(p.key) ?? 0) + p.clicks);
    groups.set(id, group);
    totals.set(p.key, (totals.get(p.key) ?? 0) + p.clicks);
    count += p.clicks;
  }
  const ordered = [...groups.values()].sort((a, b) => b.total - a.total || a.label.localeCompare(b.label));
  const missing = report.rows.reduce((n, p) => n + p.clicks, 0) - places.reduce((n, p) => n + p.clicks, 0);
  const dimension = byState ? "State or region" : "City";
  const limited = report.places.limited;
  return (
    <section id="product-places" className="paper product-places" aria-labelledby="places-title">
      <div className="spread">
        <h2 className="font-display" id="places-title">Product clicks by location</h2>
        {count > 0 && <ExportCsv name="product-locations" range={report} data={() => [
          [dimension, ...columns.map(p => p.name), "Total clicks", "Limited", "Hourly limit reached"],
          ...ordered.map(g => [g.label, ...columns.map(p => g.counts.get(p.key) ?? (limited ? "" : 0)), g.total,
            limited, report.rows.some(row => row.capped && columns.some(p => p.key === row.product))]),
        ]} />}
      </div>
      <p className="note mt-2">Compare all four products in one place or follow one product across markets. Locations are approximate. Repeat clicks count separately.</p>
      {limited && <p className="selection">Partial report. Filters, totals and CSV include only the top 1,000 product and city combinations. A dash means no entry in these rows.</p>}
      {!limited && missing > 0 && <p className="note mt-2">Excluded from this breakdown · {number.format(missing)} earlier {missing === 1 ? "click" : "clicks"} without location tracking.</p>}
      {!places.length ? <p className="selection">No regional clicks in this period. City and state filters will appear with the first recorded clicks.</p> : <>
        <Facets filters={[
          { title: "Product", value: product, options: products.map(p => p.name), change: value => apply({...filters, product:value}) },
          { title: "Country", value: country, options: places.map(p => p.country), change: value => apply({...filters, country:value, region:"", city:""}) },
          { title: "State or region", value: region, options: inCountry.map(p => p.region), change: value => apply({...filters, region:value, city:""}) },
          { title: "City", value: city, options: inRegion.map(p => p.city), change: value => apply({...filters, city:value}) },
        ]} reset={() => apply(empty)} />
        <div className="spread my-4">
          <div className="place-switch" role="group" aria-label="Group product clicks">
            {["By city", "By state or region"].map((label, i) => <button key={label} aria-pressed={byState === !!i}
              onClick={() => { setByState(!!i); setLimit(12); }}>{label}</button>)}
          </div>
          <p aria-live="polite">{count > 0
            ? `${number.format(count)} recorded ${count === 1 ? "click" : "clicks"} · ${ordered.length} ${byState ? (ordered.length === 1 ? "state or region" : "states and regions") : (ordered.length === 1 ? "city" : "cities")}`
            : "No recorded clicks match these filters."}</p>
        </div>
        {count > 0 && <>
          <table className="place-grid">
            <caption className="sr-only">Recorded clicks by product and {dimension.toLowerCase()}</caption>
            <thead><tr><th scope="col">{dimension}</th>
              {columns.map(p => <th key={p.key} scope="col">{p.name}</th>)}<th scope="col">Total</th>
            </tr></thead>
            <tbody>{ordered.slice(0, limit).map(g => (
              <tr key={g.key}><th scope="row">{g.label}</th>
                {columns.map(p => <td key={p.key}>
                  <span aria-hidden="true">{p.name}</span>
                  <b className={g.counts.has(p.key) ? "has-clicks" : ""}>{g.counts.has(p.key) ? number.format(g.counts.get(p.key)!) : limited ? "—" : "0"}</b>
                </td>)}
                <td><span aria-hidden="true">Total</span>{number.format(g.total)}</td>
              </tr>
            ))}</tbody>
            <tfoot><tr><th scope="row">All matching places</th>
              {columns.map(p => <td key={p.key}><span aria-hidden="true">{p.name}</span>{number.format(totals.get(p.key) ?? 0)}</td>)}
              <td><span aria-hidden="true">Total</span>{number.format(count)}</td>
            </tr></tfoot>
          </table>
          {ordered.length > limit && <button className="export mt-4" onClick={() => setLimit(limit + 25)}>
            Show more places ({number.format(ordered.length - limit)} remaining)
          </button>}
        </>}
      </>}
      <p className="note mt-3">Uses the dashboard date range. VPNs and mobile networks can shift locations. Missing place names appear as unknown.</p>
    </section>
  );
}
