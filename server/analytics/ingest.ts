import { AnalyticsError, CANONICAL_ORIGIN, jsonResponse } from "./http";

export function checkCollection(request: Request, endpoint: string, enabled: boolean) {
  const url = new URL(request.url);
  if (url.origin !== CANONICAL_ORIGIN || request.headers.get("Origin") !== CANONICAL_ORIGIN ||
      (request.headers.has("Sec-Fetch-Site") && request.headers.get("Sec-Fetch-Site") !== "same-origin")) {
    throw new AnalyticsError("forbidden", 403, "Collection is restricted to public production pages.");
  }
  if ((url.pathname !== endpoint && url.pathname !== endpoint + "/") || url.search) {
    throw new AnalyticsError("invalid_request", 400, "Invalid collection endpoint.");
  }
  if (request.method !== "POST") {
    const response = jsonResponse({ status: "invalid_request", message: "Only POST is supported." }, 405);
    response.headers.set("Allow", "POST");
    return response;
  }
  if (!enabled || request.headers.get("Sec-GPC") === "1" ||
      request.headers.get("DNT") === "1") {
    return jsonResponse({ status: "disabled", message: "Collection is disabled for this request." }, 503);
  }
  if (!/^application\/json(?:;\s*charset=utf-8)?$/i.test(request.headers.get("Content-Type") ?? "") ||
      (request.headers.has("Content-Encoding") && request.headers.get("Content-Encoding") !== "identity") ||
      /prefetch/i.test(`${request.headers.get("Purpose") ?? ""} ${request.headers.get("Sec-Purpose") ?? ""}`)) {
    throw new AnalyticsError("invalid_request", 400, "A JSON request is required.");
  }
  return null;
}

export async function readEvent(request: Request, field: "product" | "path"): Promise<string> {
  const invalid = () => new AnalyticsError("invalid_request", 400, "Invalid analytics payload.");
  const length = request.headers.get("Content-Length");
  if (!request.body || (length !== null && (!/^\d+$/.test(length) || Number(length) > 512))) throw invalid();
  const reader = request.body.getReader();
  const bytes = new Uint8Array(512);
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (size + value.byteLength > bytes.length) {
        await reader.cancel();
        throw invalid();
      }
      bytes.set(value, size);
      size += value.byteLength;
    }
  } finally {
    reader.releaseLock();
  }
  let body: unknown;
  try {
    body = JSON.parse(new TextDecoder("utf-8", { fatal: true, ignoreBOM: false }).decode(bytes.subarray(0, size)));
  } catch {
    throw invalid();
  }
  if (!body || typeof body !== "object" || Array.isArray(body) ||
      Object.keys(body).length !== 1 || !Object.hasOwn(body, field)) throw invalid();
  const value = (body as Record<string, unknown>)[field];
  if (typeof value !== "string" || value.length > 200) throw invalid();
  return value;
}
