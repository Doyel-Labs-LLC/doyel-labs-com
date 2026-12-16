import { expect, test, type Page } from "@playwright/test";
import { locationAnalyticsEnabled } from "../../src/lib/location-config";
import art from "../../src/lib/replay-art.json";
import { isClip, type Box, type Replay } from "../../src/lib/replays";

test.afterEach(async ({context}) => {
  // Drain local asset responses before Playwright disposes the API request context.
  await context.unrouteAll({behavior:"wait"});
});

const origin = "https://doyel-labs.com";
async function site(page:Page) {
  const sent: {body:string; headers:Record<string,string>}[] = [];
  await page.context().route("**/*", async route => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.pathname === "/api/analytics/replay/") {
      if (req.postData() === '{"start":"replay-v1"}') return route.fulfill({status:204});
      sent.push({body:req.postData() ?? "",headers:await req.allHeaders()});
      return route.fulfill({status:202,json:{status:"accepted"}});
    }
    if (url.pathname.startsWith("/api/")) return route.fulfill({status:204});
    if (url.origin === origin || url.hostname === "preview.pages.dev") {
      const response = await route.fetch({url:"http://127.0.0.1:3191"+url.pathname+url.search,maxRedirects:0});
      return route.fulfill({status:response.status(),headers:response.headers(),body:await response.body()});
    }
    if (url.hostname === "doxiedrop.app") return route.fulfill({contentType:"text/html",body:"Product"});
    return route.abort();
  });
  return sent;
}
const invitation = (page:Page) => page.getByRole("button",{name:"Help improve this page"});
async function allow(page:Page) {
  await invitation(page).click();
  await page.getByRole("button",{name:"Allow this replay"}).click();
  await expect(page.getByRole("button",{name:"Discard"})).toBeVisible();
}

test("replay never invites on sensitive pages, previews or privacy opt-outs",async ({page})=>{
  const sent = await site(page);
  for (const url of [origin+"/contact/",origin+"/admin/analytics/",origin+"/about/","https://preview.pages.dev/"]) {
    await page.goto(url);
    await page.waitForLoadState("load");
    await expect(invitation(page)).toHaveCount(0);
  }
  for (const signal of ["doNotTrack","globalPrivacyControl"]) {
    await page.addInitScript(property=>{
      for (const name of ["doNotTrack","globalPrivacyControl"]) Object.defineProperty(navigator,name,
        {value:property===name ? name==="doNotTrack"?"1":true : undefined, configurable:true});
    },signal);
    await page.goto(origin+"/");
    await page.mouse.move(120,220);
    await expect(invitation(page)).toHaveCount(0);
  }
  expect(sent).toHaveLength(0);
});

test("replay is opt-in, sends bounded geometry without text or credentials, terminates after one upload", async ({page})=>{
  const sent = await site(page);
  await page.context().addCookies([{ name:"unrelated",value:"secret",domain:"doyel-labs.com",path:"/",secure:true }]);
  await page.goto(origin+"/?secret=private#products");
  await page.mouse.move(34,54);
  if (!locationAnalyticsEnabled) return expect(invitation(page)).toHaveCount(0);
  await invitation(page).click();
  await page.getByRole("dialog").screenshot({path:"test-results/consent.png"});
  await page.getByRole("button",{name:"No thanks"}).click();
  await page.mouse.move(100,130);
  expect(sent).toHaveLength(0);
  await page.reload();
  await allow(page);
  await page.mouse.move(224,240);
  await page.mouse.wheel(0,150);
  await page.keyboard.type("private-secret");
  await page.locator("#products h2").click();
  await page.getByRole("button",{name:"Stop & send"}).click();
  await expect(page.getByText(/Replay sent and recording stopped/)).toBeVisible();
  await page.evaluate(()=>dispatchEvent(new PageTransitionEvent("pagehide")));
  expect(sent).toHaveLength(1);
  const body = JSON.parse(sent[0].body);
  expect(isClip(body)).toBe(true);
  expect(body.page).toBe("home");
  expect(body.boxes.map((box:string[])=>box[0])).toContain("doxiedrop");
  expect(sent[0].headers.cookie).toBeUndefined();
  expect(sent[0].headers.referer).toBeUndefined();
  expect(sent[0].body).not.toMatch(/private|secret|https|@|query|Our products|text|input/i);
  expect(await page.evaluate(()=>[localStorage.length,sessionStorage.length])).toEqual([0,0]);
});

test("no recording starts when server consent check fails", async ({page})=>{
  const sent = await site(page);
  await page.route("**/api/analytics/replay/", route=>route.fulfill({status:429}));
  await page.goto(origin+"/");
  if (!locationAnalyticsEnabled) return expect(invitation(page)).toHaveCount(0);
  await invitation(page).click();
  await page.getByRole("button",{name:"Allow this replay"}).click();
  await expect(page.getByText("Replay unavailable. Nothing was recorded.")).toBeVisible();
  await expect(page.getByLabel("Replay controls")).toHaveCount(0);
  expect(sent).toHaveLength(0);
});

test("discard, contact dialogs and newly enabled privacy controls prevent replay upload",async ({page})=>{
  const sent = await site(page);
  await page.goto(origin+"/work/");
  if (!locationAnalyticsEnabled) return expect(invitation(page)).toHaveCount(0);
  await allow(page);
  await page.mouse.move(55,66);
  await page.getByRole("button",{name:"Discard"}).click();
  await page.goto(origin+"/");
  await allow(page);
  await page.mouse.move(99,110);
  await page.getByRole("button",{name:"Discuss a project"}).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.locator("[aria-label='Replay controls']")).toHaveCount(0);
  await page.goto(origin+"/");
  await allow(page);
  await page.mouse.move(112,200);
  await page.evaluate(()=>Object.defineProperty(navigator,"globalPrivacyControl",{value:true}));
  await page.getByRole("button",{name:"Stop & send"}).click();
  await expect(page.getByText(/Nothing was sent/)).toBeVisible();
  expect(sent).toHaveLength(0);
});

test("replay ends after five minutes and never resumes without a fresh opt-in",async ({page})=>{
  const sent = await site(page);
  await page.clock.install();
  await page.goto(origin+"/");
  if (!locationAnalyticsEnabled) return expect(invitation(page)).toHaveCount(0);
  await allow(page);
  await page.mouse.move(234,220);
  await page.clock.fastForward(301000);
  await expect.poll(()=>sent.length).toBe(1);
  expect(JSON.parse(sent[0].body).duration).toBe(3000);
  await expect(page.getByLabel("Replay controls")).toHaveCount(0);
  await page.mouse.move(100,50);
  await page.evaluate(()=>dispatchEvent(new PageTransitionEvent("pagehide")));
  expect(sent).toHaveLength(1);
});

test("a product click records the fixed product ID on a narrow viewport, never its URL", async ({page})=>{
  const sent = await site(page);
  await page.setViewportSize({width:320,height:740});
  await page.goto(origin+"/");
  if (!locationAnalyticsEnabled) return expect(invitation(page)).toHaveCount(0);
  await allow(page);
  const popup = page.context().waitForEvent("page");
  await page.locator('#products a[href="https://doxiedrop.app"]').click();
  await (await popup).close();
  await page.evaluate(()=>dispatchEvent(new PageTransitionEvent("pagehide")));
  await expect.poll(()=>sent.length).toBe(1);
  expect(sent[0].body).toContain('"doxiedrop"');
  expect(sent[0].body).not.toContain("doxiedrop.app");
  expect(isClip(JSON.parse(sent[0].body))).toBe(true);
});

const sample: Replay = {
  hour: Math.floor(Date.now()/3600000),country:"US",region:"Wyoming",device:"Desktop",os:"Windows",
  clip:{consent:"replay-v1",page:"home",duration:138,view:320,
    boxes:[["hero",55,0,890,260],["doxiedrop",55,280,435,210],["routewage",510,280,435,210],
      ["connectionloop",55,510,435,210],["bai",510,510,435,210],["updates",55,740,890,200]],
    frames:[[0,"scroll",0,0,0,null],[12,"move",10,20,150,null],[34,"scroll",0,0,385,null],
      [56,"click",72,30,385,"routewage"],[65,"click",21,38,385,"doxiedrop"],[120,"scroll",0,0,800,null]]},
};
test("private player is on demand, supports search, seeking and heatmaps, clears on hide and rejects malformed records",async ({page})=>{
  let requests = 0;
  let fail = false;
  await page.route("**/api/admin/analytics/replays/**",route=>{
    requests++;
    return route.fulfill({json:{enabled:true,limited:false,rows:fail ? [{...sample, url:"secret"}] :
      [sample,{...sample,device:"Mobile",region:"Colorado",os:"Android"}]}});
  });
  await page.goto("/admin/analytics/");
  const panel = page.getByRole("region",{name:"Session replays"});
  const open = panel.getByRole("button",{name:"Review replays"});
  await expect(open).toBeVisible();
  expect(requests).toBe(0);
  await open.click();
  await expect(panel.getByText("2 shared replays")).toBeVisible();
  await panel.getByLabel("Device",{exact:true}).selectOption("Desktop");
  await expect(panel.getByText("1 shared replay")).toBeVisible();
  await panel.getByLabel("Product clicked").selectOption("BAI Desk");
  await expect(panel.getByText("No shared replays match these filters.")).toBeVisible();
  await panel.getByRole("button",{name:"Reset filters"}).click();
  await panel.getByRole("button",{name:"Play",exact:true}).click();
  await expect.poll(()=>panel.getByLabel("Replay position").inputValue()).not.toBe("0");
  await panel.getByRole("button",{name:"Pause"}).click();
  await panel.getByRole("button",{name:/RouteWage/}).click();
  await expect(panel.getByLabel("Replay position")).toHaveValue("56");
  await panel.screenshot({path:"test-results/replays.png"});
  await panel.getByRole("button",{name:"Click heatmap"}).click();
  await expect(panel.locator(".heat-point")).toHaveCount(2);
  for (const width of [768,375,320]) {
    await page.setViewportSize({width,height:820});
    expect(await panel.evaluate(el=>el.scrollWidth <= el.clientWidth)).toBe(true);
  }
  await panel.screenshot({path:"test-results/replay-phone.png"});
  await panel.getByRole("button",{name:"Close replays"}).click();
  await expect(panel.getByText("2 shared replays")).toHaveCount(0);
  fail = true;
  await open.click();
  await expect(panel.getByRole("alert")).toBeVisible();
  fail = false;
  await open.click();
  await expect(panel.getByText("2 shared replays")).toBeVisible();
  await page.evaluate(()=>dispatchEvent(new PageTransitionEvent("pagehide")));
  await expect(panel).toHaveCount(0);
  expect(await page.evaluate(()=>[localStorage.length,sessionStorage.length])).toEqual([0,0]);
});

for (const [slug,width,height] of [["/",1440,940],["/work/",390,844]] as const) {
  test("reconstructs opted-in product clicks over public artwork at "+width,async ({page})=>{
    test.skip(!locationAnalyticsEnabled,"Requires opt-in collection");
    const sent = await site(page);
    await page.setViewportSize({width,height});
    await page.emulateMedia({reducedMotion:"reduce"});
    await page.goto(origin+slug);
    await page.evaluate(()=>document.fonts.ready);
    await allow(page);
    const card = page.locator(".product-entry:has(.prod-shot--doxiedrop)");
    await card.evaluate(el=>{
      el.addEventListener("click",e=>e.preventDefault());
      el.scrollIntoView({block:"center"});
    });
    await card.click();
    await page.getByRole("button",{name:"Stop & send"}).click();
    await expect.poll(()=>sent.length).toBe(1);
    const clip = JSON.parse(sent[0].body);
    expect(isClip(clip)).toBe(true);
    await page.context().unrouteAll({behavior:"wait"});
    await page.setViewportSize({width:1366,height:1000});
    await page.route("**/api/admin/analytics/replays/**",route=>route.fulfill({
      json:{enabled:true,limited:false,rows:[{...sample,device:width<768?"Mobile":"Desktop",clip}]},
    }));
    await page.goto("/admin/analytics/");
    await page.getByRole("button",{name:"Review replays"}).click();
    const player = page.getByRole("region",{name:"Replay player"});
    await player.getByRole("button",{name:/· Doxie Drop/}).click();
    const sheet = player.locator(".replay-sheet");
    await expect(sheet).toHaveAttribute("src",new RegExp("^/media/replay/"+clip.page+"-"));
    await expect.poll(()=>sheet.evaluate(el=>(el as HTMLImageElement).naturalWidth)).toBe(width===1440?1440:375);
    await expect(player.locator("iframe,form,.replay-zone")).toHaveCount(0);
    const cursor = player.locator(".replay-pointer.tap svg");
    await expect(cursor).toBeVisible();
    const paper = (await sheet.boundingBox())!;
    const tip = (await cursor.boundingBox())!;
    const x = (tip.x+2-paper.x)/paper.width;
    const y = (tip.y+2-paper.y)/paper.height;
    expect(x).toBeCloseTo(width===1440?.299:.5,1);
    expect(y).toBeCloseTo(width===1440?.25:.618,2);
    await player.screenshot({path:"test-results/playback-"+width+".png"});
    await player.getByRole("button",{name:"Click heatmap"}).click();
    const heat = player.locator(".heat-point");
    await expect(heat).toHaveCount(1);
    await heat.scrollIntoViewIfNeeded();
    const background = (await player.locator(".heat-sheet img").boundingBox())!;
    const spot = (await heat.boundingBox())!;
    expect((spot.x+spot.width/2-background.x)/background.width).toBeCloseTo(x,2);
    expect((spot.y+spot.height/2-background.y)/background.height).toBeCloseTo(y,2);
    await player.screenshot({path:"test-results/heat-"+width+".png"});
  });
}

test("expanded replay preserves position, highlights events and navigates scoped heatmaps",async ({page})=>{
  const clip:Replay["clip"] = {
    ...sample.clip,view:209,duration:198,boxes:art.home.find(a=>a.width===1440)!.boxes as Box[],
    frames:[[0,"scroll",0,0,0,null],[10,"move",15,70,0,null],[22,"click",20,82,0,null],
      [45,"scroll",0,0,210,null],[56,"click",27,32,210,"doxiedrop"],[66,"click",27,33,210,"doxiedrop"],
      [82,"click",68,39,210,"routewage"],[110,"click",70,38,400,"bai"],[132,"click",30,34,400,"connectionloop"],
      [174,"click",66,42,550,"doxiedrop"],[194,"move",79,56,550,null]],
  };
  await page.route("**/api/admin/analytics/replays/**",route=>route.fulfill({
    json:{enabled:true,limited:false,rows:[{...sample,clip},{...sample,clip}]},
  }));
  await page.setViewportSize({width:1440,height:1000});
  await page.goto("/admin/analytics/");
  const press = (name:string)=>page.getByRole("button",{name,exact:true}).click({timeout:4000});
  await press("Review replays");
  await press("0:05 · Doxie Drop");
  await press("Expand");
  const modal = page.getByRole("dialog",{name:"Expanded replay"});
  await expect(modal).toBeVisible();
  await expect(modal.getByLabel("Replay position")).toHaveValue("56");
  await expect(modal.locator(".replay-marks i")).toHaveCount(7);
  await press("Next click");
  await expect(modal.getByLabel("Replay position")).toHaveValue("66");
  await press("Previous click");
  await expect(modal.locator("[aria-current=step]")).toHaveText("0:05 · Doxie Drop");
  await modal.getByLabel("Playback speed").selectOption("0.5");
  await press("Skip idle time");
  await expect(modal.getByRole("button",{name:"Skip idle time"})).toHaveAttribute("aria-pressed","true");
  await modal.screenshot({path:"test-results/replay-expanded.png",animations:"disabled"});
  await press("Click heatmap");
  await expect(modal.getByText("14 total clicks")).toBeVisible();
  await modal.getByLabel("Heatmap scope").selectOption("one");
  await expect(modal.getByText("7 total clicks")).toBeVisible();
  await expect(modal.locator(".replay-events button").first()).toHaveText("1 Doxie Drop 2");
  await modal.getByRole("button",{name:/Product updates/}).click();
  const map = modal.getByRole("region",{name:"Scroll through click heatmap"});
  expect(await map.evaluate(el=>el.scrollTop)).toBeGreaterThan(200);
  await expect(map.locator(".chosen")).toBeInViewport();
  await modal.screenshot({path:"test-results/replay-spots.png"});
  await page.keyboard.press("Escape");
  await expect(modal).not.toBeVisible();
  await press("Playback");
  await expect(page.getByLabel("Replay position")).toHaveValue("56");
  await expect(page.getByLabel("Playback speed")).toHaveValue("0.5");
  for (const width of [375,320]) {
    await page.setViewportSize({width,height:800});
    const player = page.getByRole("region",{name:"Replay player"});
    expect(await player.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
    await press("Expand");
    await expect(modal).toBeVisible();
    expect(await modal.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
    await modal.screenshot({path:"test-results/expanded-"+width+".png"});
    await press("Exit expanded view");
  }
  await press("Expand");
  await page.evaluate(()=>dispatchEvent(new PageTransitionEvent("pagehide")));
  await expect(modal).toHaveCount(0);
  await expect(page.locator(".replay-sheet")).toHaveCount(0);
});

test("linked journey plays in order, shows goal clicks, filters the cohort and clears on hide",async ({page})=>{
  const start={...sample.clip,duration:9,frames:[[0,"scroll",0,0,0,null],[5,"click",75,50,250,"routewage"]]};
  const part={...start,boxes:[["hero",0,0,1000,260]],duration:30};
  const steps=[
    {...part,page:"wage",frames:[[0,"scroll",0,0,0,null],[28,"click",63,3,0,"price"]]},
    {...part,page:"pricing",view:700,frames:[[0,"scroll",0,0,0,null],[26,"click",27,48,0,"access"]]},
  ];
  await page.route("**/api/admin/analytics/replays/**",route=>route.fulfill({
    json:{enabled:true,limited:false,rows:[{...sample,clip:start,steps},sample]},
  }));
  await page.goto("/admin/analytics/");
  const press=(name:string)=>page.getByRole("button",{name,exact:true}).click({timeoutMs:5000});
  await press("Review replays");
  const panel=page.getByRole("region",{name:"Session replays"});
  const summary=panel.getByRole("region",{name:"Product journeys"});
  await expect(summary).toContainText("Clicked through 2");
  await expect(summary).toContainText("Linked replay 1");
  await expect(summary).toContainText("Request access 1");
  await press("Linked visits only");
  await expect(panel.getByText("1 shared replay")).toBeVisible();
  await press("Play");
  await expect(panel.getByRole("img",{name:"RouteWage page reconstruction"})).toBeVisible();
  await press("Pause");
  await press("3 · RouteWage · Pricing · 0:03");
  await press("0:02 · Request access");
  await expect(panel.getByRole("img",{name:"RouteWage · Pricing page reconstruction"})).toBeVisible();
  await panel.screenshot({path:"test-results/linked-journey.png"});
  await press("Click heatmap");
  await expect(panel.locator(".heat-point")).toHaveCount(1);
  await expect(panel.locator(".heat-sheet img")).toHaveAttribute("src",/^\/media\/replay\/pricing-/);
  await expect(panel.getByRole("button",{name:"1 Request access 1",exact:true})).toBeVisible();
  await expect(panel.getByText("1 total click",{exact:true})).toBeVisible();
  await page.evaluate(()=>dispatchEvent(new PageTransitionEvent("pagehide")));
  await expect(panel).toHaveCount(0);
});
