import { loadReplays } from "./replays";
import { loadClicks } from "./product-clicks";
import { requireOwner } from "./access";
import { adminAssets } from "./admin-assets.generated";
import { AnalyticsError, errorResponse, jsonResponse, privateHeaders } from "./http";
import { loadReport, parsePreset, providerConfig } from "./provider";
import { loadLocationReport, locationReadConfig, type LocationEnv } from "./location";

export async function handleAdmin(request: Request, env: LocationEnv): Promise<Response> {
  try {
    await requireOwner(request, env);
    if (request.method !== "GET" && request.method !== "HEAD") {
      const response = jsonResponse({ status: "invalid_request", message: "Only read requests are supported." }, 405);
      response.headers.set("Allow", "GET, HEAD");
      return response;
    }
    const url = new URL(request.url);
    const locations = ["/api/admin/analytics/locations", "/api/admin/analytics/locations/"].includes(url.pathname);
    const clicks = ["/api/admin/analytics/products", "/api/admin/analytics/products/"].includes(url.pathname);
    const replays = ["/api/admin/analytics/replays", "/api/admin/analytics/replays/"].includes(url.pathname);
    if (locations || clicks || replays || url.pathname === "/api/admin/analytics" || url.pathname === "/api/admin/analytics/") {
      const origin = request.headers.get("Origin");
      if ((origin && origin !== url.origin) || request.headers.get("Sec-Fetch-Site") === "cross-site") {
        throw new AnalyticsError("forbidden", 403, "Cross-site analytics requests are not allowed.");
      }
      const preset = parsePreset(url);
      if (request.method === "HEAD") {
        if (locations || clicks || replays) locationReadConfig(env);
        else providerConfig(env);
        return new Response(null, { headers: privateHeaders() });
      }
      if (replays) return jsonResponse(await loadReplays(env, preset));
      if (clicks) return jsonResponse(await loadClicks(env, preset));
      return jsonResponse(locations ? await loadLocationReport(env, preset) : await loadReport(env, preset));
    }
    if (["/admin", "/admin/", "/admin/analytics"].includes(url.pathname)) {
      const headers = privateHeaders();
      headers.set("Location", "/admin/analytics/");
      return new Response(null, { status: 302, headers });
    }
    const path = url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname;
    const asset = Object.hasOwn(adminAssets, path) ? adminAssets[path] : undefined;
    if (!asset) throw new AnalyticsError("not_found", 404, "Not found.");
    // An HTML redirect makes Next perform a full document navigation rather
    // than carrying a public page's already-running SPA collector into admin.
    if (asset.contentType.startsWith("text/plain")) {
      const headers = privateHeaders();
      headers.set("Location", "/admin/analytics/");
      return new Response(null, { status: 307, headers });
    }
    const headers = privateHeaders(asset.scriptHashes);
    headers.set("Content-Type", asset.contentType);
    return new Response(request.method === "HEAD" ? null : asset.content, { headers });
  } catch (error) {
    return errorResponse(error);
  }
}
