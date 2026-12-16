import type { AnalyticsPreset } from "../../src/lib/analytics-contract";
import { hourlyClickLimit, isClickReport, isProductKey, type ClickReport } from "../../src/lib/product-clicks";
import { products } from "../../src/lib/products";
import { AnalyticsError, errorResponse, jsonResponse } from "./http";
import { checkCollection, readEvent } from "./ingest";
import { hourSeconds, locationReadConfig, type LocationEnv } from "./location";
import { dateWindow, rateLimit } from "./provider";

export async function handleProductClick(request: Request, env: LocationEnv) {
  try {
    const denied = checkCollection(request, "/api/analytics/product-click", env.LOCATION_ANALYTICS_ENABLED === "true");
    if (denied) return denied;
    const key = await readEvent(request, "product");
    if (!isProductKey(key)) throw new AnalyticsError("invalid_request", 400, "Unknown product.");
    const db = env.LOCATION_DB;
    if (!db) throw new AnalyticsError("unconfigured", 503, "Click collection is not configured.");
    const hour = hourSeconds(new Date());
    // Each product has an independent ceiling. No visitor identifier or geographic data.
    const [write] = await db.batch([
      db.prepare(`INSERT INTO product_click_hourly (bucket_hour, product, clicks) VALUES (?, ?, 1)
        ON CONFLICT (bucket_hour, product) DO UPDATE SET clicks = clicks + 1
        WHERE clicks < ? RETURNING clicks`).bind(hour, key, hourlyClickLimit),
      db.prepare("DELETE FROM product_click_hourly WHERE bucket_hour < ?").bind(hour - 31 * 86400),
    ]);
    if (!write.success) throw new AnalyticsError("unavailable", 503, "Click collection is unavailable.");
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
  const result = await db.prepare(`SELECT product, bucket_hour - (bucket_hour % ?) AS bucket,
      SUM(clicks) AS clicks, MAX(clicks) AS peak
    FROM product_click_hourly WHERE bucket_hour BETWEEN ? AND ?
    GROUP BY product, bucket ORDER BY bucket`)
    .bind(interval, Date.parse(from) / 1000, hourSeconds(now))
    .all<{ product: string; clicks: number; peak: number; bucket: number }>();
  if (!result.success || result.results.some(row => !isProductKey(row.product))) {
    throw new AnalyticsError("unavailable", 503, "Product counts are unavailable.");
  }
  const report = {
    period, from, to, collectionEnabled: env.LOCATION_ANALYTICS_ENABLED === "true",
    rows: products.map(({ key }) => {
      const points = result.results.filter(r => r.product === key);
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
