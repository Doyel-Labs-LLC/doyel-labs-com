import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { before, test, type TestContext } from "node:test";
import { build } from "esbuild";
import { exportJWK, generateKeyPair, SignJWT, type JWTPayload } from "jose";
import { convertV4MiniflareOptions, Miniflare } from "miniflare";
import { configuredEnv, reportFixture, schemaFixture } from "./fixtures";
import { dateWindow } from "../../server/analytics/provider";
import { isClickReport } from "../../src/lib/product-clicks";
import { isLocationReport } from "../../src/lib/location-contract";

const origin = "https://doyel-labs.com";
const ingestUrl = `${origin}/api/analytics/location/`;
const readUrl = `${origin}/api/admin/analytics/locations/`;
const hour = () => Math.floor(Date.now() / 3600000) * 3600;
const day = () => Math.floor(Date.now() / 86400000) * 86400;
const insert = `INSERT INTO location_hourly(bucket_hour,country,region,city,page_views) VALUES(?,?,?,?,1)
  ON CONFLICT(bucket_hour,country,region,city) DO UPDATE SET page_views=location_hourly.page_views+1 RETURNING page_views`;
let script: string;
let migration: string;
let pair: Awaited<ReturnType<typeof generateKeyPair>>;
let jwks: { keys: Awaited<ReturnType<typeof exportJWK>>[] };

before(async () => {
  migration = await readFile(path.join("migrations", "location", "0001_location_analytics.sql"), "utf8");
  pair = await generateKeyPair("RS256");
  jwks = { keys: [{ ...await exportJWK(pair.publicKey), kid: "location-test", alg: "RS256", use: "sig" }] };
  const bundle = await build({
    stdin: { contents: `
      import { onRequest } from ${JSON.stringify(path.resolve("functions", "_middleware.ts"))};
      import retention from ${JSON.stringify(path.resolve("workers", "location-retention", "index.ts"))};
      export default { async fetch(request,env) {
        if (new URL(request.url).pathname === "/__test/retention") {
          try { await retention.scheduled({},env); return Response.json({status:"complete"}); }
          catch { return Response.json({status:"failed"},{status:503}); }
        }
        return onRequest({request,env,next:()=>new Response("not found",{status:404})});
      }, scheduled: retention.scheduled };`, resolveDir: process.cwd(), loader: "ts" },
    bundle: true, format: "esm", platform: "browser", target: "es2022", write: false,
  });
  script = bundle.outputFiles[0].text;
});

async function token(overrides: JWTPayload = {}, signingKey = pair.privateKey) {
  const now = Math.floor(Date.now() / 1000);
  return new SignJWT({
    iss: "https://test-team.cloudflareaccess.com", aud: "a".repeat(64),
    sub: "synthetic-owner", email: "owner@example.test", type: "app",
    iat: now, nbf: now, exp: now + 1800, ...overrides,
  }).setProtectedHeader({ alg: "RS256", kid: "location-test" }).sign(signingKey);
}

async function runtime(t: TestContext, options: {
  bindings?: Record<string, string>;
  database?: boolean;
  migrate?: boolean;
  cf?: Record<string, unknown>;
} = {}) {
  const { CONTACT_KV, ...defaults } = configuredEnv();
  const outbound: string[] = [];
  const mf = new Miniflare(convertV4MiniflareOptions({
    modules: true, script, compatibilityDate: "2026-09-07", compatibilityFlags: [],
    bindings: { ...defaults, LOCATION_ANALYTICS_ENABLED: "true", ...options.bindings },
    d1Databases: options.database === false ? [] : ["LOCATION_DB"], kvNamespaces: ["CONTACT_KV"],
    cf: options.cf ?? { country: "US", region: "Wyoming", city: "Casper" },
    outboundService: async (request) => {
      outbound.push(request.url);
      if (request.url === "https://test-team.cloudflareaccess.com/cdn-cgi/access/certs") return Response.json(jwks);
      if (request.url === "https://api.cloudflare.com/client/v4/graphql") {
        const body = await request.json() as { query: string };
        if (body.query.startsWith("query AnalyticsContract")) return Response.json({ data: schemaFixture() });
        const data = reportFixture();
        const from = body.query.match(/datetime_geq: "([^"]+)"/)?.[1];
        assert.ok(from);
        data.viewer.accounts[0].trend[0].dimensions = { date: from.slice(0, 10), datetimeHour: from.replace(".000Z", "Z") };
        return Response.json({ data });
      }
      return new Response("Blocked test egress", { status: 500 });
    },
  }));
  t.after(() => mf.dispose());
  const db = options.database === false ? null : await mf.getD1Database("LOCATION_DB");
  if (db && options.migrate !== false) {
    // exec's line handling is not a SQL parser; prepare the complete trigger.
    const [tables, trigger] = migration.split("CREATE TRIGGER");
    for (const sql of tables.split(";").filter((sql) => /CREATE TABLE/.test(sql))) await db.prepare(sql).run();
    await db.prepare(`CREATE TRIGGER${trigger}`).run();
  }
  return {
    mf, db, outbound,
    post: (options: { url?: string; method?: string; body?: string; headers?: Record<string, string> } = {}) =>
      mf.dispatchFetch(options.url ?? ingestUrl, {
        method: options.method ?? "POST", body: options.method === "GET" || options.method === "OPTIONS" ? undefined : options.body ?? '{"path":"/"}',
        headers: { Origin: origin, "Content-Type": "application/json", "Sec-Fetch-Site": "same-origin", ...options.headers },
      }),
    read: async (jwt?: string, url = `${readUrl}?period=7d`, headers: Record<string, string> = {}) =>
      mf.dispatchFetch(url, { headers: { "Cf-Access-Jwt-Assertion": jwt ?? await token(), ...headers } }),
  };
}


const replayWrite = origin + "/api/analytics/replay/";
const replayRead = origin + "/api/admin/analytics/replays/?period=30d";
const example = {
  consent:"replay-v1", page:"home", view:250, duration:14,
  boxes:[["hero",0,0,1000,250]], frames:[[0,"scroll",0,0,0,null],[10,"click",20,70,0,"doxiedrop"]],
};
async function prepareGate(db: NonNullable<Awaited<ReturnType<typeof runtime>>["db"]>) {
  const sql = await readFile("migrations/location/0004_replay_gate.sql", "utf8");
  for (const statement of sql.split(";").filter(s => s.trim())) await db.prepare(statement).run();
}

test("replay gate starts disabled, isolates KV, expires in 14 days and caps concurrent writes", async t => {
  const h = await runtime(t);
  const db = h.db!;
  const kv = await h.mf.getKVNamespace("CONTACT_KV");
  await prepareGate(db);
  const start = () => h.post({url:replayWrite,body:'{"start":"replay-v1"}'});
  assert.equal((await start()).status,429);
  const post = () => h.post({url:replayWrite, body:JSON.stringify(example), headers:{
    "User-Agent":"Mozilla/5.0 (iPhone) Mobile secret", "CF-IPCity":"SecretCity",
    Referer:origin+"/?name=Secret", Cookie:"secret=1",
  }});
  assert.equal((await post()).status,429);
  assert.equal((await kv.list({prefix:"replay:v1:"})).keys.length,0);
  await db.prepare("UPDATE replay_gate SET enabled=1").run();
  assert.equal((await start()).status,204);
  const now = Math.floor(Date.now()/1000);
  const result = await Promise.all(Array.from({length:15},post));
  assert.equal(result.filter(r => r.status === 202).length,12);
  assert.equal((await start()).status,429);
  assert.equal(result.filter(r => r.status === 429).length,3);
  assert.deepEqual(await result.find(r=>r.status===202)!.json(), {status:"accepted"});
  const keys = (await kv.list({prefix:"replay:v1:"})).keys;
  assert.equal(keys.length,12);
  assert.ok(keys.every(k => k.expiration! >= now + 14 * 86400 && k.expiration! <= now + 14 * 86400 + 15));
  const data = JSON.parse((await kv.get(keys[0].name))!);
  assert.deepEqual(data,{clip:example,hour:hour()/3600,region:"Wyoming",country:"US",device:"Mobile",os:"iOS"});
  await kv.put("receipt:secret","private");
  const old = hour()/3600 - 14*24 - 1;
  await kv.put("replay:v1:" + (999999-old) + ":" + crypto.randomUUID(),JSON.stringify({...data,hour:old}));
  const response = await h.read(await token(),replayRead);
  assert.equal(response.status,200);
  assert.match(response.headers.get("Cache-Control")!,/no-store/);
  assert.equal(response.headers.get("Access-Control-Allow-Origin"),null);
  const report = await response.json() as {rows:unknown[];enabled:boolean};
  assert.equal(report.rows.length,12);
  assert.equal(report.enabled,true);
  assert.doesNotMatch(JSON.stringify(report),/secret|cookie|Casper|replay:v1:|private|Referer|User-Agent/i);
  await db.prepare("UPDATE replay_gate SET enabled=0, admissions=0").run();
  assert.equal((await post()).status,429);
  assert.equal((await kv.list({prefix:"replay:v1:"})).keys.length,13);
});

test("owner replay list bounds the library, respects date windows and ignores other keys", async t => {
  const h = await runtime(t);
  await prepareGate(h.db!);
  const kv = await h.mf.getKVNamespace("CONTACT_KV");
  const put = async (when:number) => kv.put("replay:v1:" + (999999-when) + ":" + crypto.randomUUID(),
    JSON.stringify({hour:when,clip:example,country:"US",region:"Wyoming",device:"Desktop",os:"Windows"}));
  const current = hour()/3600;
  await put(current);
  for (let i=0;i<42;i++) await put(current - 48);
  const recent = await (await h.read(await token(),replayRead.replace("30d","24h"))).json() as {rows:unknown[];limited:boolean};
  assert.equal(recent.rows.length,1);
  assert.equal(recent.limited,false);
  const week = await (await h.read(await token(),replayRead.replace("30d","7d"))).json() as {rows:{hour:number}[];limited:boolean};
  assert.equal(week.rows.length,40);
  assert.equal(week.rows[0].hour,current);
  assert.equal(week.limited,true);
});

test("replay rejects extra fields, sensitive pages, invalid timing, oversized input, privacy signals and cross-site calls", async t => {
  const h = await runtime(t);
  const db = h.db!;
  await prepareGate(db);
  await db.prepare("UPDATE replay_gate SET enabled=1").run();
  const attempt = (patch: object, headers?: Record<string,string>) =>
    h.post({url:replayWrite,body:JSON.stringify({...example,...patch}),headers});
  for (const bad of [
    {consent:null}, {page:"/admin/analytics/"}, {page:"contact"}, {page:"home?secret"}, {url:origin},
    {frames:[[0,"scroll",0,0,0,null],[3,"click",4,8,2,"bai","secret"]]},
    {boxes:[["contact",1,2,3,4]]}, {boxes:[["hero",1,2,1000,1]]}, {duration:3001}, {view:0},
    {frames:[[0,"scroll",0,0,0,null],[20,"click",5,50,1,"bai"]]},
    {frames:[[0,"scroll",0,0,0,null],[2,"move",20,70,3,"bai"]]},
    {frames:[[0,"scroll",0,0,0,null],[2,"input",20,70,3,null]]},
    {frames:Array(361).fill(example.frames[0])}, {extra:"x".repeat(16400)},
  ]) assert.equal((await attempt(bad)).status,400);
  for (const headers of [{DNT:"1"},{"Sec-GPC":"1"}]) assert.equal((await attempt({},headers)).status,503);
  assert.equal((await attempt({},{"Sec-Fetch-Site":"cross-site"})).status,403);
  assert.equal((await attempt({},{Origin:"https://example.com"})).status,403);
  assert.equal((await attempt({},{"Content-Type":"text/plain"})).status,400);
  assert.equal((await h.post({url:replayWrite+"?x",body:JSON.stringify(example)})).status,400);
  assert.equal((await h.post({url:replayWrite,method:"GET"})).status,405);
  assert.equal((await h.post({url:replayWrite.replace(origin,"https://preview.pages.dev"),body:JSON.stringify(example)})).status,403);
  assert.equal((await db.prepare("SELECT admissions FROM replay_gate").first())!.admissions,0);
  assert.equal((await (await h.mf.getKVNamespace("CONTACT_KV")).list()).keys.length,0);
  assert.equal((await h.read("",replayRead)).status,401);
  assert.equal((await h.read(await token({email:"other@example.test"}),replayRead)).status,403);
  assert.equal((await h.read(await token(),replayRead,{Origin:"https://example.test"})).status,403);
  assert.equal((await h.read(await token(),replayRead+"&key=receipt:secret")).status,400);
});

const clickUrl = origin + "/api/analytics/product-click/";
const productsUrl = origin + "/api/admin/analytics/products/";
async function installClicks(db: NonNullable<Awaited<ReturnType<typeof runtime>>["db"]>) {
  for (const name of ["0002_product_clicks", "0003_product_click_places"]) {
    await db.prepare(await readFile(`migrations/location/${name}.sql`, "utf8")).run();
  }
}

test("clicks are isolated, atomic hourly counts with bounded retention and owner-only reports", async t => {
  const h = await runtime(t);
  const db = h.db!;
  await installClicks(db);
  const cols = await db.prepare("PRAGMA table_info(product_click_hourly)").all();
  assert.deepEqual(cols.results.map(row => row.name), ["bucket_hour", "product", "clicks"]);
  const seed = db.prepare("INSERT INTO product_click_hourly VALUES (?, ?, ?)");
  await seed.bind(hour() - 32 * 86400, "bai", 40).run();
  await seed.bind(hour() - 8 * 86400, "routewage", 7).run();
  await seed.bind(hour() - 2 * 86400, "connectionloop", 3).run();
  const seedPlace = db.prepare("INSERT INTO product_click_places_hourly VALUES (?, ?, ?, ?, ?, ?)");
  await seedPlace.bind(hour() - 32 * 86400, "bai", "US", "Ohio", "Columbus", 40).run();
  await seedPlace.bind(hour() - 8 * 86400, "routewage", "CA", "Ontario", "Toronto", 7).run();
  const post = (key: string) => h.post({url: clickUrl, body: JSON.stringify({ product: key })});
  for (const r of await Promise.all(Array.from({length: 5}, () => post("doxiedrop")))) {
    assert.equal(r.status, 202);
    assert.deepEqual(await r.json(), { status: "accepted" });
    assert.equal(r.headers.get("Access-Control-Allow-Origin"), null);
  }
  assert.equal(await db.prepare("SELECT * FROM product_click_hourly WHERE product='bai'").first(), null);
  assert.equal(await db.prepare("SELECT * FROM location_hourly").first(), null);
  for (const period of ["24h", "7d", "30d"] as const) {
    const response = await h.read(await token(), productsUrl + "?period=" + period);
    assert.equal(response.status, 200);
    assert.match(response.headers.get("Cache-Control")!, /no-store/);
    const report = await response.json();
    assert.ok(isClickReport(report, period));
    assert.deepEqual(report.places.rows.find(r => r.product === "doxiedrop"),
      { product: "doxiedrop", country: "US", region: "Wyoming", city: "Casper", clicks: 5 });
    assert.equal(report.places.rows.some(r => r.product === "routewage"), period === "30d");
    assert.equal(report.places.rows.some(r => r.product === "connectionloop"), false);
    assert.equal(report.rows.find(r => r.product === "doxiedrop")?.trend.at(-1)?.clicks, 5);
    assert.deepEqual(Object.fromEntries(report.rows.map(r => [r.product, r.clicks])), {
      doxiedrop: 5, bai: 0, routewage: period === "30d" ? 7 : 0, connectionloop: period === "24h" ? 0 : 3,
    });
  }
  await seed.bind(hour(), "bai", 249).run();
  assert.equal((await post("bai")).status, 202);
  assert.equal((await post("bai")).status, 429);
  assert.equal((await post("routewage")).status, 202);
  const capped = await (await h.read(await token(), productsUrl)).json();
  assert.ok(isClickReport(capped, "7d"));
  assert.equal(capped.places.rows.find(p => p.product === "bai")?.clicks, 1);
  assert.equal(await db.prepare("SELECT * FROM product_click_places_hourly WHERE city='Columbus'").first(), null);
  assert.equal(capped.rows.find(r => r.product === "bai")?.capped, true);
  assert.equal((await h.read("", productsUrl)).status, 401);
  assert.equal((await h.read(await token({ email: "other@example.test" }), productsUrl)).status, 403);
  assert.equal((await h.read(await token(), productsUrl, { Origin: "https://example.test" })).status, 403);
  assert.equal((await h.read(await token(), productsUrl + "?period=year")).status, 400);
});

test("product places ignore browser location headers and omit identities, raw timestamps and unknown metadata", async t => {
  const h = await runtime(t, {cf: { country: "XX", region: "", city: "", latitude: "secret" }});
  const db = h.db!;
  await installClicks(db);
  const request = {url: clickUrl, body: '{"product":"routewage"}', headers: {
    "CF-IPCity": "UntrustedCity", "CF-IPCountry": "GB", "CF-Connecting-IP": "192.0.2.1",
    Cookie: "id=secret", "User-Agent": "secret", Referer: origin + "/?secret",
  }};
  assert.equal((await h.post(request)).status, 202);
  const report = await (await h.read(await token(), productsUrl)).json();
  assert.ok(isClickReport(report, "7d"));
  assert.deepEqual(report.places, {limited: false, rows: [
    {product:"routewage", country:"?", region:"?", city:"?", clicks:1},
  ]});
  assert.equal(isClickReport({...report, places: {limited:false, rows:[{...report.places.rows[0], clicks: 2}]}}, "7d"), false);
  assert.deepEqual((await db.prepare("PRAGMA table_info(product_click_places_hourly)").all()).results.map(r => r.name),
    ["bucket_hour", "product", "country", "region", "city", "clicks"]);
  await db.prepare("INSERT INTO product_click_hourly VALUES (?, 'bai', 250)").bind(hour()).run();
  await db.prepare("INSERT INTO product_click_places_hourly VALUES (?, 'bai', 'US', 'Ohio', 'Columbus', 250)").bind(hour()).run();
  assert.equal((await h.post({...request, body:'{"product":"bai"}'})).status, 429);
  assert.equal((await db.prepare("SELECT SUM(clicks) AS n FROM product_click_places_hourly WHERE product='bai'").first())!.n, 250);
});

test("public click intake rejects invalid data, alternate origins, prefetch and privacy opt-outs", async t => {
  const h = await runtime(t);
  await installClicks(h.db!);
  const url = clickUrl;
  const body = '{"product":"routewage"}';
  for (const value of ["{}", '{"product":"other"}', '{"product":"bai","city":"Casper"}', " ".repeat(512) + body]) {
    assert.equal((await h.post({ url, body: value })).status, 400);
  }
  for (const headers of [{ DNT: "1" }, { "Sec-GPC": "1" }]) {
    assert.equal((await h.post({ url, body, headers })).status, 503);
  }
  assert.equal((await h.post({ url, body, headers: { Origin: "https://example.test" } })).status, 403);
  assert.equal((await h.post({ url, body, headers: { Purpose: "prefetch" } })).status, 400);
  assert.equal((await h.post({ url, method: "GET" })).status, 405);
  assert.equal(await h.db!.prepare("SELECT * FROM product_click_hourly").first(), null);
  assert.equal(await h.db!.prepare("SELECT * FROM product_click_places_hourly").first(), null);
});

test("native D1 stores hourly aggregates only; repeated UPSERT and new geographic buckets spend one admission each", async (t) => {
  const h = await runtime(t);
  for (let i = 0; i < 3; i++) {
    const response = await h.post({ headers: {
      "CF-IPCity": "UntrustedCity", "CF-IPCountry": "CA", "User-Agent": "ForbiddenStoredAgent",
      "Cookie": "visitor=ForbiddenStoredCookie", Referer: `${origin}/?email=private@example.test`,
    } });
    assert.equal(response.status, 202);
    assert.deepEqual(await response.json(), { status: "accepted" });
    assert.match(response.headers.get("Cache-Control")!, /no-store/);
    assert.equal(response.headers.get("Access-Control-Allow-Origin"), null);
  }
  await h.db!.prepare(insert).bind(hour(), "CA", "Ontario", "Toronto").run();
  assert.deepEqual((await h.db!.prepare("SELECT * FROM location_hourly ORDER BY country").all()).results, [
    { bucket_hour: hour(), country: "CA", region: "Ontario", city: "Toronto", page_views: 1 },
    { bucket_hour: hour(), country: "US", region: "Wyoming", city: "Casper", page_views: 3 },
  ]);
  assert.equal((await h.db!.prepare("SELECT accepted FROM location_daily_budget").first())!.accepted, 4);
  assert.deepEqual((await h.db!.prepare("SELECT * FROM location_metadata").all()).results, [{ singleton: 1, first_hour: hour() }]);
  assert.deepEqual(h.outbound, []);
  const kv = await h.mf.getKVNamespace("CONTACT_KV");
  assert.deepEqual((await kv.list()).keys, []);
  const tables = (await h.db!.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name LIKE 'location_%' ORDER BY name").all()).results;
  assert.deepEqual(tables.map((row) => row.name), ["location_daily_budget", "location_hourly", "location_metadata"]);
  assert.deepEqual((await h.db!.prepare("PRAGMA table_info(location_hourly)").all()).results.map((row) => row.name),
    ["bucket_hour", "country", "region", "city", "page_views"]);
});

test("native D1 concurrent atomic increments, cap boundary, zero-write rejection and next-day admission", async (t) => {
  const h = await runtime(t);
  const responses = await Promise.all(Array.from({ length: 40 }, () => h.post()));
  assert.ok(responses.every((response) => response.status === 202));
  assert.equal((await h.db!.prepare("SELECT page_views FROM location_hourly").first())!.page_views, 40);
  await h.db!.prepare("UPDATE location_daily_budget SET accepted=4995").run();
  const boundary = await Promise.all(Array.from({ length: 30 }, () => h.post()));
  assert.equal(boundary.filter((response) => response.status === 202).length, 5);
  assert.equal(boundary.filter((response) => response.status === 429).length, 25);
  assert.equal((await h.db!.prepare("SELECT accepted FROM location_daily_budget").first())!.accepted, 5000);
  assert.equal((await h.db!.prepare("SELECT page_views FROM location_hourly").first())!.page_views, 45);
  for (const city of ["Casper", "NewCityAtCap"]) {
    const result = await h.db!.prepare(insert).bind(hour(), "US", "Wyoming", city).run();
    assert.deepEqual(result.results, []);
    assert.equal(result.meta.changes, 0);
    assert.equal(result.meta.rows_written, 0);
  }
  await h.db!.prepare(insert).bind(day() + 86400, "US", "Wyoming", "NextDay").run();
  assert.equal((await h.db!.prepare("SELECT accepted FROM location_daily_budget WHERE day_start=?").bind(day() + 86400).first())!.accepted, 1);
  const report = await (await h.read()).json();
  assert.ok(isLocationReport(report));
  assert.deepEqual(report.cappedDays, [new Date(day() * 1000).toISOString().slice(0, 10)]);
  assert.equal(report.pageViews, 45); // The future row is not in the current report.
});

test("native D1 failed insert and failed batch roll back budget, aggregate and initial metadata", async (t) => {
  const h = await runtime(t);
  await assert.rejects(h.db!.prepare(insert).bind(hour(), "US", "Wyoming", "x".repeat(101)).run(), /CHECK/);
  for (const table of ["location_hourly", "location_daily_budget", "location_metadata"]) {
    assert.equal((await h.db!.prepare(`SELECT COUNT(*) AS n FROM ${table}`).first())!.n, 0);
  }
  await assert.rejects(h.db!.batch([
    h.db!.prepare(insert).bind(hour(), "US", "Wyoming", "Casper"),
    h.db!.prepare("INSERT INTO location_metadata(singleton,first_hour) VALUES(2,?)").bind(hour()),
  ]), /CHECK/);
  for (const table of ["location_hourly", "location_daily_budget", "location_metadata"]) {
    assert.equal((await h.db!.prepare(`SELECT COUNT(*) AS n FROM ${table}`).first())!.n, 0);
  }
  assert.equal((await h.post()).status, 202);
});

test("ingest rejects alternate hosts, cross-origin, unsafe methods, bodies, encodings and nonpublished paths before D1", async (t) => {
  const h = await runtime(t, { migrate: false });
  for (const host of ["http://doyel-labs.com", "https://www.doyel-labs.com", "https://website-8xx.pages.dev",
    "https://preview.website-8xx.pages.dev", "https://doyel-labs.com:8443", "http://localhost"]) {
    assert.equal((await h.post({ url: `${host}/api/analytics/location/` })).status, 403);
  }
  for (const headers of [{ Origin: "" }, { Origin: "https://evil.invalid" }, { "Sec-Fetch-Site": "cross-site" }]) {
    assert.equal((await h.post({ headers })).status, 403);
  }
  for (const method of ["GET", "OPTIONS", "PUT", "DELETE"]) assert.equal((await h.post({ method })).status, 405);
  for (const body of ["{}", "[]", "null", "broken", '{"path":"/","city":"spoof"}', "x".repeat(513),
    '{"path":"/admin/analytics/"}', '{"path":"/api/contact"}', '{"path":"/404/"}', '{"path":"/_not-found/"}',
    '{"path":"/_next/static/a.js"}', '{"path":"/unknown/"}', '{"path":"/?email=secret"}',
    '{"path":"/#hash"}', '{"path":"https://doyel-labs.com/"}', '{"path":"/%63ontact/"}']) {
    assert.equal((await h.post({ body })).status, 400, body);
  }
  for (const headers of [{ "Content-Type": "text/plain" }, { "Content-Encoding": "gzip" }, { Purpose: "prefetch" }, { "Sec-Purpose": "prefetch" }]) {
    assert.equal((await h.post({ headers })).status, 400);
  }
  assert.equal((await h.post({ url: `${ingestUrl}?path=/` })).status, 400);
  assert.equal((await h.post({ url: `${ingestUrl}anything` })).status, 400);
  assert.deepEqual(h.outbound, []);
});

test("GPC, DNT and runtime-off suppress collection without D1; unconfigured and storage errors are explicit", async (t) => {
  const h = await runtime(t, { migrate: false });
  for (const headers of [{ "Sec-GPC": "1" }, { DNT: "1" }]) {
    const response = await h.post({ headers });
    assert.equal(response.status, 503);
    assert.equal((await response.json() as { status: string }).status, "disabled");
  }
  const failed = await h.post();
  assert.equal(failed.status, 503);
  assert.equal((await failed.json() as { status: string }).status, "unavailable");
  const missing = await runtime(t, { database: false });
  assert.equal((await (await missing.post()).json() as { status: string }).status, "unconfigured");
  for (const flag of ["", "false", "TRUE", "1"]) {
    const off = await runtime(t, { bindings: { LOCATION_ANALYTICS_ENABLED: flag }, migrate: false });
    assert.equal((await (await off.post()).json() as { status: string }).status, "disabled");
  }
});

test("unknown and bounded trusted geo values are explicit; SQL-shaped labels are bound, not executable", async (t) => {
  const unknown = await runtime(t, { cf: { country: "XX", region: "x".repeat(101), city: "line\nbreak" } });
  assert.equal((await unknown.post()).status, 202);
  const report = await (await unknown.read()).json();
  assert.ok(isLocationReport(report));
  assert.equal(report.cityCount, 0);
  assert.equal(report.countryCount, 0);
  assert.equal(report.unknownCityViews, 1);
  assert.deepEqual(report.breakdowns.cities.rows, [{ country: "?", region: "?", city: "?", pageViews: 1 }]);
  const attack = "Casper'); DROP TABLE location_hourly;--";
  const quoted = await runtime(t, { cf: { country: "US", region: "A".repeat(100), city: attack } });
  assert.equal((await quoted.post()).status, 202);
  const result = await (await quoted.read()).json();
  assert.ok(isLocationReport(result));
  assert.equal(result.breakdowns.cities.rows[0].city, attack);
  assert.equal(result.breakdowns.cities.rows[0].region!.length, 100);
});

test("signed native owner reads each UTC preset, independent top20 tables and bounded aggregate output", async (t) => {
  const h = await runtime(t);
  const now = new Date();
  const dates = [hour(), ...(["24h", "7d", "30d"] as const).flatMap((preset) => {
    const from = Date.parse(dateWindow(preset, now).from) / 1000;
    return [from, from - 3600];
  })];
  for (const [index, bucket] of dates.entries()) {
    await h.db!.prepare(insert).bind(bucket, "US", "Wyoming", `City${index}`).run();
  }
  for (let index = 0; index < 23; index++) await h.db!.prepare(insert).bind(hour(), "CA", `Region${index}`, `Top${index}`).run();
  for (const period of ["24h", "7d", "30d"] as const) {
    const response = await h.read(await token(), `${readUrl}?period=${period}`);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("Access-Control-Allow-Origin"), null);
    assert.match(response.headers.get("Cache-Control")!, /no-store/);
    const report = await response.json();
    assert.ok(isLocationReport(report));
    const from = Date.parse(dateWindow(period, now).from) / 1000;
    assert.equal(report.pageViews, dates.filter((bucket) => bucket >= from).length + 23);
    assert.equal(report.from, dateWindow(period, now).from);
    assert.ok(report.cityCount >= 23);
    assert.ok(report.places.rows.length >= 23);
    assert.equal(report.unknownCityViews, 0);
    assert.equal(report.breakdowns.cities.rows.length, 20);
    assert.equal(report.breakdowns.cities.limited, true);
    assert.equal(report.breakdowns.regions.rows.length, 20);
    assert.equal(report.breakdowns.countries.limited, false);
    assert.doesNotMatch(JSON.stringify(report), /visitor|requestPath|cookie|userAgent|latitude|longitude|postal|owner@example/);
  }
  assert.ok(h.outbound.every((url) => url.endsWith("/cdn-cgi/access/certs")));
});

test("location reads reject missing/forged/wrong-owner/service credentials, alternate domains and arbitrary scopes", async (t) => {
  const h = await runtime(t);
  const forged = await generateKeyPair("RS256");
  for (const [jwt, status] of [
    ["", 401], [await token({}, forged.privateKey), 401],
    [await token({ email: "other@example.test" }), 403], [await token({ service_token_id: "synthetic" }), 403],
  ] as const) assert.equal((await h.read(jwt)).status, status);
  for (const host of ["https://www.doyel-labs.com", "https://website-8xx.pages.dev", "https://preview.website-8xx.pages.dev",
    "http://doyel-labs.com", "https://doyel-labs.com:8443"]) {
    assert.equal((await h.read(await token(), `${host}/api/admin/analytics/locations/`)).status, 403);
  }
  for (const query of ["period=forever", "period=7d&period=30d", "country=US", "period=7d&site=other", "period=7d&from=2020-01-01", "period=';DROP TABLE location_hourly;--"]) {
    assert.equal((await h.read(await token(), `${readUrl}?${query}`)).status, 400);
  }
  assert.equal((await h.read(await token(), readUrl, { Origin: "https://elsewhere.invalid" })).status, 403);
  assert.equal((await h.read(await token(), readUrl, { "Sec-Fetch-Site": "cross-site" })).status, 403);
});

test("location empty, global read-off, collection-off, storage failure and RUM independence remain honest", async (t) => {
  const h = await runtime(t, { bindings: { LOCATION_ANALYTICS_ENABLED: "false", CF_ANALYTICS_API_TOKEN: "" } });
  const empty = await (await h.read()).json();
  assert.ok(isLocationReport(empty));
  assert.equal(empty.status, "empty");
  assert.equal(empty.collectionStart, null);
  assert.equal(empty.collectionEnabled, false);
  assert.equal((await h.read(await token(), `${origin}/api/admin/analytics/`)).status, 503);
  const off = await runtime(t, { bindings: { ANALYTICS_ENABLED: "false" } });
  assert.equal((await (await off.read()).json() as { status: string }).status, "disabled");
  assert.equal((await off.post()).status, 202); // Private-read gate is not the collection gate.
  const broken = await runtime(t, { migrate: false });
  const failure = await broken.read();
  assert.equal(failure.status, 503);
  assert.doesNotMatch(await failure.text(), /pageViews|empty|SELECT|location_hourly/);
  assert.equal((await broken.read(await token(), `${origin}/api/admin/analytics/`)).status, 200);
});

test("private location throttle has a separate scope and never spends RUM's six-query budget", async (t) => {
  const h = await runtime(t);
  const jwt = await token();
  for (let count = 0; count < 6; count++) assert.equal((await h.read(jwt)).status, 200);
  assert.equal((await h.read(jwt)).status, 429);
  assert.equal((await h.read(jwt, `${origin}/api/admin/analytics/`)).status, 200);
  const kv = await h.mf.getKVNamespace("CONTACT_KV");
  const keys = (await kv.list()).keys.map((key) => key.name);
  assert.ok(keys.some((key) => key.startsWith("analytics:locations:")));
  assert.ok(keys.some((key) => key.startsWith("analytics:owner:")));
});

test("retention runs real scheduled handler; indexed bounded deletes keep 31-day boundary and coarse feature start", async (t) => {
  const h = await runtime(t);
  const cutoff = hour() - 31 * 86400;
  for (const bucket of [cutoff - 86400, cutoff - 3600, cutoff, hour()]) {
    await h.db!.prepare(insert).bind(bucket, "US", "Wyoming", "Casper").run();
  }
  const response = await h.mf.dispatchFetch(`${origin}/__test/retention`);
  assert.equal(response.status, 200);
  assert.deepEqual((await h.db!.prepare("SELECT bucket_hour FROM location_hourly ORDER BY bucket_hour").all()).results.map((row) => row.bucket_hour), [cutoff, hour()]);
  assert.equal((await h.db!.prepare("SELECT first_hour FROM location_metadata").first())!.first_hour, cutoff - 86400);
  assert.equal((await h.db!.prepare("SELECT COUNT(*) AS n FROM location_daily_budget WHERE day_start < ?").bind(cutoff - cutoff % 86400).first())!.n, 0);
  const plan = await h.db!.prepare("EXPLAIN QUERY PLAN SELECT * FROM location_hourly WHERE bucket_hour < ? ORDER BY bucket_hour LIMIT 1000").bind(cutoff).all();
  assert.match(JSON.stringify(plan.results), /PRIMARY KEY/);
  assert.deepEqual(h.outbound, []);
  const broken = await runtime(t, { migrate: false });
  assert.equal((await broken.mf.dispatchFetch(`${origin}/__test/retention`)).status, 503);
});

test("retention batches stop at 8000 rows, signal backlog, and finish safely on the next invocation", async (t) => {
  const h = await runtime(t);
  for (let days = 33; days <= 35; days++) {
    await h.db!.prepare(`WITH RECURSIVE seq(n) AS (SELECT 1 UNION ALL SELECT n+1 FROM seq WHERE n<3000)
      INSERT INTO location_hourly(bucket_hour,country,region,city,page_views)
      SELECT ?, 'US', 'Wyoming', CAST(n AS TEXT), 1 FROM seq`).bind(hour() - days * 86400).run();
  }
  assert.equal((await h.db!.prepare("SELECT COUNT(*) AS n FROM location_hourly").first())!.n, 9000);
  assert.equal((await h.mf.dispatchFetch(`${origin}/__test/retention`)).status, 503);
  assert.equal((await h.db!.prepare("SELECT COUNT(*) AS n FROM location_hourly").first())!.n, 1000);
  assert.equal((await h.mf.dispatchFetch(`${origin}/__test/retention`)).status, 200);
  assert.equal((await h.db!.prepare("SELECT COUNT(*) AS n FROM location_hourly").first())!.n, 0);
  assert.equal((await h.db!.prepare("SELECT COUNT(*) AS n FROM location_daily_budget").first())!.n, 0);
});

test("linked visits are site-bound, expire, and consume both codes atomically without exposing them",async t=>{
  const h=await runtime(t);
  const db=h.db!;
  await prepareGate(db);
  await db.prepare(await readFile("migrations/location/0005_journey.sql","utf8")).run();
  await db.prepare("UPDATE replay_gate SET enabled=1").run();
  const code=crypto.randomUUID();
  const clip={...example,frames:[example.frames[0],[10,"click",10,50,0,"routewage"]]};
  const send=(handoff:string,part=clip)=>h.post({url:replayWrite,body:JSON.stringify({consent:"journey-v1",handoff,clip:part})});
  const url=replayWrite+"journey/";
  const claim=(code:string,steps?:unknown,headers:Record<string,string>={})=>h.post({
    url,body:JSON.stringify({consent:"journey-v1",code,steps}),headers:{Origin:"https://routewage.com",...headers}});
  assert.equal((await send(code,example)).status,400);
  assert.equal((await send(code)).status,202);
  const saved=await db.prepare("SELECT * FROM journey_codes").first();
  assert.ok(!JSON.stringify(saved).includes(code));
  assert.equal((await claim(code,undefined,{Origin:"https://example.org"})).status,403);
  assert.equal((await claim(code,undefined,{Origin:"https://baidesk.app"})).status,409);
  for (const headers of [{DNT:"1"},{"Sec-GPC":"1"},{Cookie:"test=x"}]) {
    assert.equal((await claim(code,undefined,headers as Record<string,string>)).status,403);
  }
  const results=await Promise.all([claim(code),claim(code)]);
  assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);
  const {upload}=await results.find(r=>r.status===200)!.json() as {upload:string};
  const steps=[{...example,page:"wage",frames:[example.frames[0],[9,"click",11,12,0,"price"]]},
    {...example,page:"pricing",frames:[example.frames[0],[10,"click",45,66,0,"access"]]}];
  for(const invalid of [[{...steps[0],page:"contact"}],[{...steps[0],email:"a"}],[{...steps[0],page:"desk"}],Array(9).fill(steps[0])]) {
    assert.equal((await claim(upload,invalid)).status,400);
  }
  assert.equal((await claim(code,steps)).status,409);
  await db.prepare("UPDATE replay_gate SET enabled=0").run();
  assert.equal((await claim(upload,steps)).status,409);
  await db.prepare("UPDATE replay_gate SET enabled=1").run();
  const attempts=await Promise.all([claim(upload,steps),claim(upload,steps)]);
  assert.deepEqual(attempts.map(r=>r.status).sort(),[202,409]);
  const report=await h.read(undefined,replayRead);
  assert.equal(report.status,200);
  const raw=await report.text();
  assert.deepEqual(JSON.parse(raw).rows[0].steps,steps);
  assert.ok(!raw.includes(upload)&&!raw.includes(code)&&!raw.includes("replay:v1:"));
  const expired=crypto.randomUUID();
  await send(expired);
  await db.prepare("UPDATE journey_codes SET expires=0").run();
  assert.equal((await claim(expired)).status,409);
  const loop="https://connectionloop.app";
  const pre=await h.post({url,method:"OPTIONS",headers:{Origin:loop}});
  assert.equal(pre.status,204);
  assert.equal(pre.headers.get("Access-Control-Allow-Origin"),loop);
  assert.equal(pre.headers.get("Access-Control-Allow-Credentials"),null);
});
