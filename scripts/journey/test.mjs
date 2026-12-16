// Offline integration tests. Every request is intercepted in a fresh context.
import {chromium} from "@playwright/test";
import {randomUUID} from "node:crypto";
import assert from "node:assert/strict";
import path from "node:path";
import fs from "node:fs";
import {isSteps,isClip} from "../../src/lib/replays.ts";
const [rw,loop,desk]=process.argv.slice(2);
const studio="https://doyel-labs.com";
const products={"https://routewage.com":[rw,"routewage"],"https://connectionloop.app":[loop,"connectionloop"],"https://baidesk.app":[desk,"bai"]};
const browser=await chromium.launch({channel:process.env.REPLAY_BROWSER||undefined});
try {
  for (const [origin,[dir,site]] of Object.entries(products)) {
    const ctx=await browser.newContext({reducedMotion:"reduce",serviceWorkers:"block",viewport:{width:1440,height:940}});
    const messages=[],issues=[];
    const upload=randomUUID();
    const errors=[];
    ctx.on("page",tab=>tab.on("pageerror",error=>errors.push(error.message)));
    await ctx.route("**/*",async r=>{
      const req=r.request(),u=new URL(req.url());
      if (![studio,origin].includes(u.origin)) return r.abort();
      if(u.pathname.startsWith("/api/")){
        if(req.method()==="OPTIONS")return r.fulfill({status:204,headers:{"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"Content-Type","Access-Control-Allow-Methods":"POST"}});
        if(u.pathname==="/api/analytics/replay/") {
          const data=req.postDataJSON();
          if(data.start) return r.fulfill({status:204});
          issues.push(data);
          return r.fulfill({status:202});
        }
        if(["/api/linked-visit","/api/analytics/replay/journey/"].includes(u.pathname)){
          const data=req.postDataJSON();
          messages.push({data,headers:await req.allHeaders()});
          return r.fulfill({json:{upload},status:data.steps?202:200,headers:{"Access-Control-Allow-Origin":origin}});
        }
        return r.fulfill({status:204});
      }
      const root=path.resolve(u.origin===studio?"out":dir);
      let file=path.resolve(root,"."+decodeURIComponent(u.pathname));
      if(u.pathname.endsWith("/")) file=path.join(file,"index.html");
      else if(!path.extname(file))file+=".html";
      if (!file.startsWith(root+path.sep)||!fs.existsSync(file)) return r.fulfill({status:404});
      const policy=fs.readFileSync(path.join(root,"_headers"),"utf8").match(/Content-Security-Policy: (.+)/)?.[1];
      return r.fulfill({path:file,headers:policy && u.origin!==studio?{"Content-Security-Policy":policy}:{}});
    });
    const tab=await ctx.newPage();
    tab.setDefaultTimeout(5000);
    await tab.goto(origin);
    assert.equal(await tab.locator(".dl-visit").count(),0);
    await tab.goto(origin+"/?unrelated=1#dl-visit="+randomUUID());
    assert.equal(await tab.locator(".dl-visit").count(),0);
    await tab.goto(origin+"/#dl-visit="+randomUUID());
    await tab.getByRole("button",{name:"No thanks",exact:true}).click();
    assert.equal(messages.length,0);
    await tab.goto(studio);
    await tab.getByRole("button",{name:"Help improve this page"}).click();
    await tab.getByRole("button",{name:"Allow linked visit"}).click();
    await tab.getByRole("button",{name:"Discard"}).waitFor();
    const arrived=ctx.waitForEvent("page",{timeout:6000});
    await tab.locator('.product-entry[href="'+origin+'"]').click();
    const next=await arrived;
    next.setDefaultTimeout(5000);
    await next.waitForLoadState("domcontentloaded");
    assert.equal(next.url(),origin+"/");
    assert.equal(messages.length,0);
    assert.equal(issues.length,1);
    assert.ok(isClip(issues[0].clip));
    assert.equal(issues[0].clip.frames.at(-1)[5],site);
    const button=(name)=>next.getByRole("button",{name,exact:true});
    await button("Share linked visit").click();
    await button("Stop & send").waitFor();
    await next.mouse.move(320,420);
    if(site==="routewage"){
      await next.locator('header nav a[href="/pricing"]').click();
      await next.getByRole("heading",{name:"Early access",exact:true}).waitFor();
      await next.locator('main a[href="/contact"]').first().click();
    }else if(site==="bai"){
      await next.locator("[data-download]").first().click();
    }else{
      await next.locator('main a[href="#get"]').first().click();
      await button("Stop & send").click();
    }
    await next.getByText("Replay sent.",{exact:true}).waitFor({state:"attached"});
    assert.equal(messages.length,2);
    assert.equal(messages[0].data.code,issues[0].handoff);
    assert.equal(messages[1].data.code,upload);
    for(const {headers} of messages) {
      assert.equal(headers.origin,origin);
      assert.ok(!headers.referer && !headers.cookie);
    }
    const {steps}=messages[1].data;
    assert.ok(isSteps(steps,site));
    if(site==="routewage")assert.deepEqual(steps.map(s=>s.page),["wage","pricing"]);
    assert.equal(steps.at(-1).frames.at(-1)[5],site==="connectionloop"?"getApp":"access");
    assert.equal(await next.locator(".dl-visit button").count(),0);
    assert.deepEqual(errors,[]);
    console.log(site,"passed",steps.map(s=>s.page));
    await ctx.close();
  }
} finally {await browser.close();}
