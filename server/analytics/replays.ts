import { endpoint, handleJourney, register, validCode } from "./journeys";
import type { AnalyticsPreset } from "../../src/lib/analytics-contract";
import { isDestination, isClip, isReplay, lifetime, replayLimit, type Replay, type ReplayReport } from "../../src/lib/replays";
import { AnalyticsError, errorResponse, jsonResponse, privateHeaders, readBoundedJson } from "./http";
import { checkCollection } from "./ingest";
import { coarseLocation, locationReadConfig, type EdgeLocation, type LocationEnv } from "./location";
import { dateWindow, rateLimit } from "./provider";

const namespace = "replay:v1:";
const maxBytes = 16384;
const hourMs = 3600000;
function unavailable() {
  return new AnalyticsError("unavailable", 503, "Replays are unavailable.");
}
function storage(env: LocationEnv) {
  const { db, kv } = locationReadConfig(env);
  if (!("list" in kv) || typeof kv.list !== "function") throw unavailable();
  return { db, kv: kv as typeof kv & {
    list(options: { prefix: string; limit: number }): Promise<{ keys: { name: string }[]; list_complete: boolean }>;
  } };
}

// Classify locally. Never persist the source header, version, IP, city or coordinates.
function platform(request: Request): Pick<Replay, "device" | "os"> {
  const ua = (request.headers.get("User-Agent") ?? "").slice(0,512);
  const os = /iPhone|iPad|iPod/.test(ua) ? "iOS" : /Android/.test(ua) ? "Android" :
    /Windows/.test(ua) ? "Windows" : /Macintosh/.test(ua) ? "macOS" :
    /CrOS/.test(ua) ? "ChromeOS" : /Linux/.test(ua) ? "Linux" : "Other";
  const device = /iPad|Tablet/.test(ua) || (os === "Android" && !/Mobile/.test(ua)) ? "Tablet" :
    /Mobile|iPhone|iPod/.test(ua) ? "Mobile" : "Desktop";
  return { os, device };
}

export async function handleReplay(request: Request, env: LocationEnv, cf?: EdgeLocation) {
  try {
    if (new URL(request.url).pathname===endpoint) return handleJourney(request,env);
    const denied = checkCollection(request, "/api/analytics/replay",
      env.LOCATION_ANALYTICS_ENABLED === "true" && env.ANALYTICS_ENABLED === "true");
    if (denied) return denied;
    const invalid = () => new AnalyticsError("invalid_request", 400, "Invalid replay.");
    if (request.headers.get("Sec-Fetch-Site") !== "same-origin" || !request.body ||
        Number(request.headers.get("Content-Length")) > maxBytes) throw invalid();
    const payload:unknown = await readBoundedJson(new Response(request.body), maxBytes).catch(() => { throw invalid(); });
    const link = payload && typeof payload==="object" && "handoff" in payload ? payload : null;
    if (link && (!("clip" in link) || !("consent" in link) || link.consent!=="journey-v1" ||
        Object.keys(link).length!==3 || !validCode(link.handoff))) throw invalid();
    const clip=link && "clip" in link ? link.clip : payload;
    const { db, kv } = storage(env);
    const hour = Math.floor(Date.now() / hourMs);
    // Consent handshake checks the operator switch and server-side privacy
    // signals before attaching any handlers. It creates no identifier or record.
    if (clip && typeof clip === "object" && "start" in clip &&
        clip.start === "replay-v1" && Object.keys(clip).length === 1) {
      const available = await db.prepare(`SELECT 1 FROM replay_gate
        WHERE singleton = 1 AND enabled = 1 AND (hour < ? OR (hour = ? AND admissions < 12))`)
        .bind(hour,hour).first();
      return available ? new Response(null, {status:204, headers:privateHeaders()}) :
        jsonResponse({status:"unavailable"},429);
    }
    if (!isClip(clip)) throw invalid();
    const product=clip.frames.at(-1)?.[5];
    if(link && !isDestination(product)) throw invalid();
    const { country, region } = coarseLocation(cf);
    const record: Replay = { hour, country,
      region: /^[\p{L}\p{M} .’'-]{1,80}$/u.test(region) ? region : "?",
      ...platform(request), clip };
    if (!isReplay(record)) throw invalid();
    // Atomic admission budget and a fail-closed operator switch. D1 holds
    // only the switch, hour and count, never replay contents or identifiers.
    const allowed = await db.prepare(`UPDATE replay_gate SET admissions = CASE WHEN hour = ? THEN admissions + 1 ELSE 1 END, hour = ?
      WHERE singleton = 1 AND enabled = 1 AND (hour < ? OR (hour = ? AND admissions < 12)) RETURNING admissions`)
      .bind(hour, hour, hour, hour).first();
    if (!allowed) return jsonResponse({status:"unavailable"}, 429);
    // Newest hour first in a prefix-only listing. Never return a storage key.
    const key = namespace + String(999999 - hour).padStart(6, "0") + ":" + crypto.randomUUID() + (link?":j":"");
    await kv.put(key, JSON.stringify(record), { expirationTtl: lifetime });
    if(link && validCode(link.handoff) && isDestination(product)) await register(db,product,link.handoff,key);
    return jsonResponse({ status: "accepted" }, 202);
  } catch (error) {
    return errorResponse(error);
  }
}

export async function loadReplays(env: LocationEnv, period: AnalyticsPreset, now = new Date()): Promise<ReplayReport> {
  const { db, kv } = storage(env);
  await rateLimit(kv, now.getTime(), "replays");
  const gate = await db.prepare("SELECT enabled FROM replay_gate WHERE singleton = 1").first<{enabled:number}>();
  if (!gate || ![0,1].includes(gate.enabled)) throw unavailable();
  const from = Math.max(Date.parse(dateWindow(period, now).from), now.getTime() - lifetime * 1000);
  const listing = await kv.list({ prefix: namespace, limit: replayLimit + 1 });
  const keys = listing.keys.filter(({name}) => {
    if (!/^replay:v1:\d{6}:[0-9a-f-]{36}(?::j)?$/.test(name)) return false;
    const time = (999999 - Number(name.split(":")[2])) * hourMs;
    return time >= from && time <= now.getTime();
  });
  const records = await Promise.all(keys.slice(0, replayLimit).map(async ({name}) => {
    const raw = await kv.get(name);
    if (!raw) return null;
    if (raw.length > maxBytes + 512) throw unavailable();
    const row: unknown = JSON.parse(raw);
    if (!isReplay(row) || row.hour !== 999999 - Number(name.split(":")[2])) throw unavailable();
    if (name.endsWith(":j")) {
      const tail=await kv.get("linked:"+name);
      if (tail && tail.length<=20480) {
        const paired={...row,steps:JSON.parse(tail)};
        if (isReplay(paired)) return paired;
      }
    }
    return row;
  }));
  return { enabled: gate.enabled === 1 && env.LOCATION_ANALYTICS_ENABLED === "true",
    limited: keys.length > replayLimit || (!listing.list_complete && keys.length === listing.keys.length),
    rows: records.filter((row): row is Replay => row !== null) };
}
