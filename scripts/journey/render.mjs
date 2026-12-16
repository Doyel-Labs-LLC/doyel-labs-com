// Render only the static marketing exports. Never open an app, account or profile.
import {chromium} from "@playwright/test";
import {createHash} from "node:crypto";
import {writeFile} from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
const [route,loop,desk]=process.argv.slice(2);
if(!route||!loop||!desk) throw Error("Pass RouteWage dist, ConnectionLoop web and BAI Desk root directories");
const pages={wage:route,pricing:route,how:route,about:route,compliance:route,loop,desk};
const files={pricing:"pricing",how:"how-it-works",about:"about",compliance:"compliance"};
const browser=await chromium.launch({channel:process.env.REPLAY_BROWSER||undefined});
const manifest={};
try {
 for(const [name,dir] of Object.entries(pages)) {
  const tab=await browser.newPage({javaScriptEnabled:false,reducedMotion:"reduce",serviceWorkers:"block"});
  const root=path.resolve(dir);
  const origin="https://render.invalid";
  await tab.route("**/*",async route=>{
    const url=new URL(route.request().url());
    const file=path.resolve(root,"."+url.pathname);
    if (url.origin!==origin || !file.startsWith(root+path.sep) ||
        !["document","stylesheet","image","font"].includes(route.request().resourceType())) return route.abort();
    await route.fulfill({path:file});
  });
  manifest[name]=[];
  for (const width of [390,820,1440]) {
    await tab.setViewportSize({width,height:900});
    await tab.goto(origin+"/"+(files[name]??"index")+".html");
    const layout=await tab.evaluate(async()=>{
      document.body.classList.remove("is-loading");
      await document.fonts.ready;
      await Promise.all(Array.from(document.images,i=>i.decode()));
      const header=document.querySelector("header");
      const height=document.documentElement.scrollHeight;
      const boxes=[];
      for(const [id,selector] of [["hero","main section"],["footer","footer"]]){
        const r=document.querySelector(selector)?.getBoundingClientRect();
        if(r?.height)boxes.push([id,...[r.x/innerWidth,r.y/height,r.width/innerWidth,r.height/height].map(n=>Math.round(n*1000))]);
      }
      return {height,boxes,header:header && ["fixed","sticky"].includes(getComputedStyle(header).position)?header.offsetHeight:0};
    });
    if(!layout.boxes.length)throw Error("No page geometry");
    const buf=await sharp(await tab.screenshot({fullPage:true,animations:"disabled"})).webp({quality:83}).toBuffer();
    const file=name+"-"+width+"-"+createHash("sha256").update(buf).digest("hex").slice(0,10)+".webp";
    await writeFile("public/media/replay/"+file,buf);
    manifest[name].push({file,width,...layout});
    console.log(name,width,layout.height);
  }
  await tab.close();
 }
} finally {await browser.close();}
await writeFile("src/lib/journey-art.json",JSON.stringify(manifest,null,2)+"\n");
