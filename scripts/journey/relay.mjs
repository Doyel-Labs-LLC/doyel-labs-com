// Run against the actual Worker entry points with intercepted upstream traffic.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import path from "node:path";
import { build } from "esbuild";
import { Miniflare, convertV4MiniflareOptions } from "miniflare";

const [wage,desk]=process.argv.slice(2);
for(const [dir,file,origin] of [[wage,"worker/index.ts","https://routewage.com"],[desk,"worker.js","https://baidesk.app"]]){
  const entry=path.resolve(dir,file);
  const script=(await build({entryPoints:[entry],bundle:true,platform:"browser",format:"esm",
    external:["cloudflare:email"],write:false})).outputFiles[0].text;
  const body=JSON.stringify({code:randomUUID(),consent:"journey-v1"});
  const result=JSON.stringify({upload:randomUUID()});
  let calls=0;
  let status=200;
  const mf=new Miniflare(convertV4MiniflareOptions({
    modules:true,script,compatibilityDate:"2026-10-01",outboundService:async r=>{
      calls++;
      assert.equal(r.url,"https://doyel-labs.com/api/analytics/replay/journey/");
      assert.equal(r.headers.get("Origin"),origin);
      assert.equal(r.headers.get("Cookie"),null);
      assert.equal(r.headers.get("Authorization"),null);
      assert.equal(await r.text(),body);
      return status===302 ? Response.redirect("https://example.invalid/") : new Response(result,{status});
    },
  }));
  const post=(headers={})=>mf.dispatchFetch(origin+"/api/linked-visit",{method:"POST",headers:{
    Origin:origin,"Content-Type":"application/json","Sec-Fetch-Site":"same-origin",
    Cookie:"irrelevant=test",Authorization:"synthetic",...headers,
  },body});
  try {
    for (const headers of [{Origin:"https://example.invalid"},{"Sec-Fetch-Site":"cross-site"},{"Sec-GPC":"1"},{DNT:"1"}]) {
      assert.equal((await post(headers)).status,403);
    }
    assert.equal(calls,0);
    const response=await post();
    assert.equal(response.status,200);
    assert.equal(response.headers.get("Cache-Control"),"no-store");
    assert.equal(await response.text(),result);
    for (status of [202,409,302]) assert.equal((await post()).status,status===302?503:status);
    assert.equal(calls,4);
    console.log(origin,"relay checks passed");
  } finally {await mf.dispose();}
}
