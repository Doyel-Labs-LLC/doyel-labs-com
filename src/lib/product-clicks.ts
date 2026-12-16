import type { AnalyticsPreset } from "./analytics-contract";
import { products, type Product } from "./products";

export const hourlyClickLimit = 250;
export type ProductKey = Product["key"];
export function isProductKey(value: unknown): value is ProductKey {
  return products.some(product => product.key === value);
}

export type ClickReport = {
  period: AnalyticsPreset;
  from: string;
  to: string;
  collectionEnabled: boolean;
  rows: { product: ProductKey; clicks: number; capped: boolean; trend: { time: string; clicks: number }[] }[];
};

export function isClickReport(value: unknown, period: AnalyticsPreset): value is ClickReport {
  if (!value || typeof value !== "object") return false;
  const report = value as Partial<ClickReport>;
  const rows = report.rows;
  const interval = period === "24h" ? 3600000 : 86400000;
  const validTrend = (row: ClickReport["rows"][number]) =>
    Array.isArray(row.trend) && row.trend.length <= (period === "24h" ? 24 : period === "7d" ? 7 : 30) &&
    row.trend.every((point, i) => point && typeof point.time === "string" &&
      Date.parse(point.time) % interval === 0 && Date.parse(point.time) >= Date.parse(report.from!) &&
      Date.parse(point.time) <= Date.parse(report.to!) && (!i || Date.parse(row.trend[i-1].time) < Date.parse(point.time)) &&
      Number.isSafeInteger(point.clicks) && point.clicks > 0 && point.clicks <= hourlyClickLimit * interval / 3600000) &&
    row.trend.reduce((sum, point) => sum + point.clicks, 0) === row.clicks;
  return report.period === period && typeof report.collectionEnabled === "boolean" &&
    typeof report.from === "string" && typeof report.to === "string" &&
    Number.isFinite(Date.parse(report.from)) && Date.parse(report.from) < Date.parse(report.to) &&
    Array.isArray(rows) && rows.length === products.length &&
    rows.every(row => row && isProductKey(row.product) && typeof row.capped === "boolean" &&
      Number.isSafeInteger(row.clicks) && row.clicks >= 0 && validTrend(row)) &&
    new Set(rows.map(row => row.product)).size === products.length;
}
