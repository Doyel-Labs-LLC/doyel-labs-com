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
  rows: { product: ProductKey; clicks: number; capped: boolean }[];
};

export function isClickReport(value: unknown, period: AnalyticsPreset): value is ClickReport {
  if (!value || typeof value !== "object") return false;
  const report = value as Partial<ClickReport>;
  const rows = report.rows;
  return report.period === period && typeof report.collectionEnabled === "boolean" &&
    typeof report.from === "string" && typeof report.to === "string" &&
    Number.isFinite(Date.parse(report.from)) && Date.parse(report.from) < Date.parse(report.to) &&
    Array.isArray(rows) && rows.length === products.length &&
    rows.every(row => row && isProductKey(row.product) && typeof row.capped === "boolean" &&
      Number.isSafeInteger(row.clicks) && row.clicks >= 0 && row.clicks <= hourlyClickLimit * 24 * 30) &&
    new Set(rows.map(row => row.product)).size === products.length;
}
