import type { D1Database } from "@cloudflare/workers-types";
import { destinations,isDestination,isSteps,lifetime,type Destination } from "../../src/lib/replays";
import { CANONICAL_ORIGIN,privateHeaders,readBoundedJson } from "./http";
import { locationReadConfig,type LocationEnv } from "./location";

const seconds=()=>Math.floor(Date.now()/1000);
export const validCode=(key:unknown):key is string=>typeof key==="string" &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(key);
async function digest(code:string) {
  const bytes=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(code));
  return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,"0")).join("");
}

export async function register(db:D1Database,product:Destination,code:string,source:string) {
  const now=seconds();
  await db.batch([
    db.prepare("DELETE FROM journey_codes WHERE expires<=?").bind(now),
    db.prepare("INSERT INTO journey_codes (digest,product,source,stage,expires) VALUES (?,?,?,0,?)")
      .bind(await digest(code),product,source,now+120),
  ]);
}

const enabled="EXISTS (SELECT 1 FROM replay_gate WHERE singleton=1 AND enabled=1)";
export const endpoint="/api/analytics/replay/journey/";
export async function handleJourney(request:Request,env:LocationEnv) {
  // Only the public destination may claim a handoff. No reader, private
  // analytics API, cookies, referrer or credentials are available here.
  const url=new URL(request.url);
  const origin=request.headers.get("Origin");
  const site=Object.keys(destinations).find(k=>isDestination(k) && destinations[k].origin===origin);
  const headers=privateHeaders();
  headers.set("Vary","Origin");
  const reply=(status:number,body?:string)=>new Response(body??null,{status,headers});
  if(url.origin!==CANONICAL_ORIGIN || url.pathname!==endpoint || url.search || !isDestination(site) ||
    request.headers.has("Cookie") || request.headers.has("Authorization")) return reply(403);
  if(site==="connectionloop"){
    headers.set("Access-Control-Allow-Origin",destinations.connectionloop.origin);
    headers.set("Access-Control-Allow-Methods","POST");
    headers.set("Access-Control-Allow-Headers","Content-Type");
    if(request.method==="OPTIONS") return reply(204);
  }
  if(request.method!=="POST" || request.headers.get("Sec-GPC")==="1" || request.headers.get("DNT")==="1" ||
    env.ANALYTICS_ENABLED!=="true" || env.LOCATION_ANALYTICS_ENABLED!=="true" ||
    request.headers.has("Content-Encoding") || !/^application\/json$/i.test(request.headers.get("Content-Type")??"") ||
    !request.body || Number(request.headers.get("Content-Length"))>20480) return reply(403);
  const data:unknown=await readBoundedJson(new Response(request.body),20480).catch(()=>null);
  if(!data || typeof data!=="object" || !("code" in data) || !validCode(data.code) ||
    !("consent" in data) || data.consent!=="journey-v1" ||
    Object.keys(data).length!==("steps" in data?3:2)) return reply(400);
  try {
    const {db,kv}=locationReadConfig(env);
    const hash=await digest(data.code);
    const now=seconds();
    if (!("steps" in data)) {
      const upload=crypto.randomUUID();
      const changed=await db.prepare(`UPDATE journey_codes SET stage=1,digest=?,expires=?
        WHERE digest=? AND product=? AND stage=0 AND expires>? AND ${enabled} RETURNING stage`)
        .bind(await digest(upload),now+330,hash,site,now).first();
      if (!changed) return reply(409);
      headers.set("Content-Type","application/json");
      return reply(200,JSON.stringify({upload}));
    }
    if(!isSteps(data.steps,site)) return reply(400);
    const row=await db.prepare(`DELETE FROM journey_codes WHERE digest=? AND product=? AND stage=1
      AND expires>? AND ${enabled} RETURNING source`).bind(hash,site,now).first<{source:string}>();
    if (!row) return reply(409);
    // Store a separate immutable tail. Its lifetime never exceeds the parent.
    const start=(999999-Number(row.source.split(":")[2]))*3600;
    await kv.put("linked:"+row.source,JSON.stringify(data.steps),{expirationTtl:start+lifetime-now});
    return reply(202);
  } catch {return reply(503);}
}
