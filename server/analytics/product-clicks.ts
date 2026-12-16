import type { AnalyticsPreset } from "../../src/lib/analytics-contract";
import { hourlyClickLimit, isClickReport, isProductKey, type ClickReport } from "../../src/lib/product-clicks";
import { products } from "../../src/lib/products";
import { AnalyticsError, errorResponse, jsonResponse } from "./http";
import { checkCollection, readEvent } from "./ingest";
import { coarseLocation, type EdgeLocation, hourSeconds, locationReadConfig, type LocationEnv } from "./location";
import { dateWindow, rateLimit } from "./provider";

export async function handleProductClick(request: Request, env: LocationEnv, cf?: EdgeLocation) {
  try {
    const denied = checkCollection(request, "/api/analytics/product-click", env.LOCATION_ANALYTICS_ENABLED === "true");
    if (denied) return denied;
    const key = await readEvent(request, "product");
    if (!isProductKey(key)) throw new AnalyticsError("invalid_request", 400, "Unknown product.");
    const db = env.LOCATION_DB;
    if (!db) throw new AnalyticsError("unconfigured", 503, "Click collection is not configured.");
    const hour = hourSeconds(new Date());
    const { country, region, city } = coarseLocation(cf);
    const cutoff = hour - 31 * 86400;
    // Both increments run in one D1 batch. Check the global product ceiling
    // before either write so new locations cannot spend extra admissions.
    const [place, write] = await db.batch([
      db.prepare(`INSERT INTO product_click_places_hourly (bucket_hour, product, country, region, city, clicks)
        SELECT ?, ?, ?, ?, ?, 1 WHERE NOT EXISTS (
          SELECT 1 FROM product_click_hourly WHERE bucket_hour = ? AND product = ? AND clicks >= ?
        )
        ON CONFLICT (bucket_hour, product, country, region, city)
        DO UPDATE SET clicks = clicks + 1`).bind(hour, key, country, region, city, hour, key, hourlyClickLimit),
      db.prepare(`INSERT INTO product_click_hourly (bucket_hour, product, clicks) VALUES (?, ?, 1)
        ON CONFLICT (bucket_hour, product) DO UPDATE SET clicks = clicks + 1
        WHERE clicks < ? RETURNING clicks`).bind(hour, key, hourlyClickLimit),
      db.prepare("DELETE FROM product_click_hourly WHERE bucket_hour < ?").bind(cutoff),
      db.prepare("DELETE FROM product_click_places_hourly WHERE bucket_hour < ?").bind(cutoff),
    ]);
    if (!place.success || !write.success) throw new AnalyticsError("unavailable", 503, "Click collection is unavailable.");
    if (!write.results.length) return jsonResponse({ status: "limited" }, 429);
    return jsonResponse({ status: "accepted" }, 202);
  } catch (error) {
    return errorResponse(error);
  }
}

export async function loadClicks(env: LocationEnv, period: AnalyticsPreset, now = new Date()): Promise<ClickReport> {
  const { db, kv } = locationReadConfig(env);
  await rateLimit(kv, now.getTime(), "products");
  const { from, to } = dateWindow(period, now);
  const interval = period === "24h" ? 3600 : 86400;
  // Only the period-wide place totals leave D1. No per-place timestamps.
  const bounds = [Date.parse(from) / 1000, hourSeconds(now)];
  const [result, places] = await db.batch<Record<string, unknown>>([
    db.prepare(`SELECT product, bucket_hour - (bucket_hour % ?) AS bucket,
      SUM(clicks) AS clicks, MAX(clicks) AS peak
    FROM product_click_hourly WHERE bucket_hour BETWEEN ? AND ?
    GROUP BY product, bucket ORDER BY bucket`)
      .bind(interval, ...bounds),
    db.prepare(`SELECT product, country, region, city, SUM(clicks) AS clicks
      FROM product_click_places_hourly WHERE bucket_hour BETWEEN ? AND ?
      GROUP BY product, country, region, city
      ORDER BY clicks DESC, product, country, region, city LIMIT 1001`).bind(...bounds),
  ]);
  if (!places.success || !result.success || result.results.some(row => !isProductKey(row.product))) {
    throw new AnalyticsError("unavailable", 503, "Product counts are unavailable.");
  }
  const report = {
    period, from, to, collectionEnabled: env.LOCATION_ANALYTICS_ENABLED === "true",
    places: { rows: places.results.slice(0, 1000), limited: places.results.length > 1000 },
    rows: products.map(({ key }) => {
      const points = result.results.filter(r => r.product === key).map(r => {
        if (typeof r.bucket !== "number" || typeof r.clicks !== "number" || typeof r.peak !== "number") {
          throw new AnalyticsError("unavailable", 503, "Invalid product trend.");
        }
        return { bucket: r.bucket, clicks: r.clicks, peak: r.peak };
      });
      return {
        product: key, clicks: points.reduce((sum, point) => sum + point.clicks, 0),
        capped: points.some(point => point.peak === hourlyClickLimit),
        trend: points.map(point => ({ time: new Date(point.bucket * 1000).toISOString(), clicks: point.clicks })),
      };
    }),
  };
  if (!isClickReport(report, period)) throw new AnalyticsError("unavailable", 503, "Invalid product totals.");
  return report;
}
