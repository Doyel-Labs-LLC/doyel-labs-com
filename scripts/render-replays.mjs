// Run after npm run build. Only the static, public Home and Work exports
// are used. No browser profile, page scripts, network or session data.
import { chromium } from "@playwright/test";
import sharp from "sharp";
import { mkdir, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import path from "node:path";
import { sectionSelectors } from "../src/lib/replay-sections.ts";

const root = path.resolve("out");
const dir = "public/media/replay";
await mkdir(dir, {recursive:true});
const browser = await chromium.launch({channel:process.env.REPLAY_BROWSER || undefined});
const manifest = {home:[],work:[]};
try {
  const tab = await browser.newPage({javaScriptEnabled:false, reducedMotion:"reduce", serviceWorkers:"block"});
  const origin = "https://render.invalid";
  await tab.route("**/*", async route => {
    const url = new URL(route.request().url());
    const file = path.resolve(root,"." + url.pathname + (url.pathname.endsWith("/") ? "index.html" : ""));
    if (url.origin !== origin || !file.startsWith(root + path.sep) ||
        !["document","stylesheet","font","image"].includes(route.request().resourceType())) return route.abort();
    await route.fulfill({path:file});
  });
  for (const [name, pathname] of [["home","/"],["work","/work/"]]) {
    for (const width of [375,430,768,1024,1280,1440,1920]) {
      await tab.setViewportSize({width,height:900});
      await tab.goto(origin + pathname);
      const layout = await tab.evaluate(async selectors => {
        // Match the space reserved above the catalog by the active opt-in.
        document.querySelector(".product-entry").parentElement.style.marginTop = "40px";
        await Promise.all(Array.from(document.images, img => img.decode()));
        await document.fonts.ready;
        const height = document.documentElement.scrollHeight;
        const boxes = [];
        for (const [key, selector] of selectors) {
          const rect = document.querySelector(selector)?.getBoundingClientRect();
          if (rect?.height) boxes.push([key, ...[rect.x/innerWidth,rect.y/height,rect.width/innerWidth,rect.height/height]
            .map(v => Math.round(v*1000))]);
        }
        return {height,header:document.querySelector("header").offsetHeight,boxes};
      },sectionSelectors);
      if (layout.boxes.length < 8) throw new Error("Incomplete public layout");
      const image = await sharp(await tab.screenshot({fullPage:true,animations:"disabled"})).webp({quality:84}).toBuffer();
      const hash = createHash("sha256").update(image).digest("hex").slice(0,10);
      const file = name + "-" + width + "-" + hash + ".webp";
      await writeFile(dir + "/" + file,image);
      manifest[name].push({file,width,...layout});
      console.log(file,layout.height);
    }
  }
} finally { await browser.close(); }
await writeFile("src/lib/replay-art.json",JSON.stringify(manifest,null,2).replace(/\[\s+("[a-z]+",\s+\d+,\s+\d+,\s+\d+,\s+\d+)\s+\]/g,(_,box)=>"["+box.replace(/\s+/g," ")+"]")+"\n");
