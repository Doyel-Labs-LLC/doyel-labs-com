import { productKeys, type Zone } from "./replays";

export const sectionSelectors: [Zone, string][] = [
  ["hero","main > section:first-of-type"], ["story","main .studio-story"], ["services","#services"],
  ["updates","#updates"], ["payroll","#payroll"], ["steadfast","#steadfast"], ["footer","footer"],
];
for (const key of productKeys) sectionSelectors.push([key, ".product-entry:has(.prod-shot--" + key + ")"]);
