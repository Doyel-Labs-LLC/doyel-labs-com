"use client";

import { useEffect } from "react";
import { canCollectLocation, locationAnalyticsEnabled } from "@/lib/location-config";
import { products } from "@/lib/products";

// One listener covers the catalog, updates and footer across client-side navigation.
// Derive only the product key. Never send the source URL or destination.
export function ProductClicks() {
  useEffect(() => {
    if (!locationAnalyticsEnabled) return;
    function record(event: MouseEvent) {
      if (!event.isTrusted || event.defaultPrevented ||
          event.button !== (event.type === "auxclick" ? 1 : 0) ||
          !(event.target instanceof Element)) return;
      const link = event.target.closest<HTMLAnchorElement>("a[href]");
      if (!link || !canCollectLocation(location.origin, location.pathname) ||
          navigator.doNotTrack === "1" ||
          (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl) return;
      const product = products.find(p => p.url === link.origin);
      if (!product) return;
      // Leave navigation entirely to the link. No retry after an uncertain delivery.
      void fetch("/api/analytics/product-click/", {
        method: "POST", credentials: "omit", mode: "same-origin", cache: "no-store",
        redirect: "error", referrerPolicy: "no-referrer", keepalive: true,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ product: product.key }),
      }).catch(() => {});
    }
    document.addEventListener("click", record);
    document.addEventListener("auxclick", record);
    return () => {
      document.removeEventListener("click", record);
      document.removeEventListener("auxclick", record);
    };
  }, []);
  return null;
}
