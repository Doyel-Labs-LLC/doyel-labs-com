"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { analytics, ANALYTICS_ORIGIN } from "@/lib/analytics-config";
import { locationAnalyticsEnabled } from "@/lib/location-config";
import { products } from "@/lib/products";
import { sectionSelectors } from "@/lib/replay-sections";
import { isDestination, isClip, maxFrames, maxTicks, type Box, type Clip, type Frame, type ReplayPage } from "@/lib/replays";

const sensitive = 'form, input, textarea, select, iframe, [contenteditable], [role="textbox"], [role="dialog"], dialog[open]';
const blocked = () => navigator.doNotTrack === "1" ||
  (navigator as Navigator & {globalPrivacyControl?: boolean}).globalPrivacyControl === true;
function eligible(): ReplayPage | null {
  if (location.origin !== ANALYTICS_ORIGIN || analytics.provider !== "cloudflare" || !locationAnalyticsEnabled ||
      blocked() || window.top !== window.self) return null;
  return location.pathname === "/" ? "home" : location.pathname === "/work/" ? "work" : null;
}
const clamp = (n: number, max = 1000) => Math.round(Math.min(max, Math.max(0,n)));
function layout(height: number): Box[] {
  const boxes: Box[] = [];
  for (const [id, selector] of sectionSelectors) {
    const rect = document.querySelector(selector)?.getBoundingClientRect();
    if (!rect || !rect.width || !rect.height) continue;
    const x = clamp(rect.left / innerWidth * 1000,999);
    const y = clamp((rect.top + scrollY) / height * 1000,999);
    boxes.push([id, x, y, Math.max(1,clamp(rect.width / innerWidth * 1000,1000-x)),
      Math.max(1,clamp(rect.height / height * 1000,1000-y))]);
  }
  return boxes;
}

type Phase = "off" | "invite" | "checking" | "unavailable" | "active" | "discarded" | "sending" | "sent" | "failed";
function begin(page: ReplayPage, linked:boolean, phase: (next: Phase) => void) {
  const start = performance.now();
  const width = innerWidth;
  const height = document.documentElement.scrollHeight;
  const view = Math.max(1,clamp(innerHeight / height * 1000));
  const boxes = layout(height);
  const scroll = () => clamp(scrollY / Math.max(1,height-innerHeight) * 1000);
  const ticks = () => clamp((performance.now() - start) / 100,maxTicks);
  const frames: Frame[] = [[0,"scroll",0,0,scroll(),null]];
  const controller = new AbortController();
  const options = { capture: true, passive: true, signal: controller.signal };
  const unsafe = () => eligible() !== page || !!document.querySelector(sensitive);
  function finish(save: boolean,handoff?:string) {
    if (controller.signal.aborted) return;
    controller.abort();
    observer.disconnect();
    clearTimeout(timer);
    const clip: Clip = { consent:"replay-v1", page, view, boxes, frames, duration:Math.max(1,ticks()) };
    if (!save || unsafe() || !isClip(clip)) {
      frames.length = 0;
      phase("discarded");
      return;
    }
    phase("sending");
    void fetch("/api/analytics/replay/", {
      method:"POST", credentials:"omit", mode:"same-origin", cache:"no-store", redirect:"error",
      referrerPolicy:"no-referrer", keepalive:true, headers:{"Content-Type":"application/json"},
      body:JSON.stringify(handoff?{consent:"journey-v1",handoff,clip}:clip),
    }).then(response => phase(response.status === 202 ? "sent" : "failed")).catch(() => phase("failed"));
    frames.length = 0;
  }
  const timer = window.setTimeout(() => finish(true), maxTicks * 100);
  const observer = new MutationObserver(() => { if (unsafe()) finish(false); });
  observer.observe(document.body, {subtree:true,childList:true,attributes:true,attributeFilter:["open","contenteditable","role"]});
  let sampled = -2;
  function capture(event: Event) {
    if (!event.isTrusted || controller.signal.aborted) return;
    if (unsafe()) return finish(false);
    const target = event.target instanceof Element ? event.target : null;
    if (target?.closest("[data-replay-control]")) return;
    if (target?.closest('[aria-haspopup="dialog"],a[href^="/contact"],a[href*="/admin/"]')) {
      if (event.type === "click") finish(false);
      return;
    }
    const time = ticks();
    const click = event.type === "click" || event.type === "auxclick";
    if (!click && time - sampled < 2) return;
    if (event.type === "scroll") {
      if (event.target !== document || frames[frames.length-1][4] === scroll()) return;
      frames.push([time,"scroll",0,0,scroll(),null]);
    } else if (event instanceof MouseEvent) {
      if (click && (event.detail === 0 || event.button > 1)) return;
      const link = click ? target?.closest<HTMLAnchorElement>("a[href]") : null;
      const product = link ? products.find(p => p.url === link.origin)?.key ?? null : null;
      frames.push([time,click ? "click" : "move",clamp(event.clientX / innerWidth * 100,100),
        clamp(event.clientY / innerHeight * 100,100),scroll(),product]);
      // Only an ordinary link activation may carry a one-use handoff.
      // Never decorate links at rest, copied links or a page-only replay.
      if (linked && isDestination(product) && link && event.type==="click" && event.button===0 &&
          !event.defaultPrevented && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey &&
          link.pathname==="/" && !link.search && !link.hash && link.target==="_blank") {
        const href=link.href;
        const code=crypto.randomUUID();
        link.hash="dl-visit="+code;
        setTimeout(()=>{if(link.hash==="#dl-visit="+code) link.href=href;},0);
        finish(true,code);
        return;
      }
    } else return;
    sampled = time;
    if (frames.length >= maxFrames || time >= maxTicks) finish(true);
  }
  for (const event of ["pointermove","click","auxclick","scroll"]) document.addEventListener(event,capture,options);
  document.addEventListener("visibilitychange", () => { if (document.hidden) finish(true); }, options);
  window.addEventListener("pagehide", () => finish(true), options);
  window.addEventListener("resize", () => { if (Math.abs(innerWidth-width)>40) finish(true); }, options);
  return finish;
}

export function ReplayChoice() {
  const [phase,setPhase] = useState<Phase>("off");
  const dialog = useRef<HTMLDialogElement>(null);
  const pending = useRef<AbortController | null>(null);
  const stop = useRef<ReturnType<typeof begin> | null>(null);
  useEffect(() => {
    if (eligible() && window.CSS.supports("selector(:has(*))")) setPhase("invite");
    return () => { pending.current?.abort(); stop.current?.(false); stop.current = null; };
  }, []);
  async function accept(linked=false) {
    if (pending.current) return;
    const page = eligible();
    if (!page || document.hidden) return;
    const controller = new AbortController();
    pending.current = controller;
    const timeout = setTimeout(() => controller.abort(), 6000);
    const cancel = () => controller.abort();
    document.addEventListener("visibilitychange", cancel);
    setPhase("checking");
    try {
      const response = await fetch("/api/analytics/replay/", {
        method:"POST", credentials:"omit", mode:"same-origin", cache:"no-store", redirect:"error",
        referrerPolicy:"no-referrer", headers:{"Content-Type":"application/json"},
        body:JSON.stringify({start:"replay-v1"}), signal:controller.signal,
      });
      if (response.status !== 204 || controller.signal.aborted || document.hidden ||
          eligible() !== page || document.querySelector(sensitive)) {
        setPhase("unavailable");
        return;
      }
      setPhase("active");
      stop.current = begin(page, linked, setPhase);
    } catch {
      setPhase("unavailable");
    } finally {
      clearTimeout(timeout);
      document.removeEventListener("visibilitychange",cancel);
      pending.current = null;
    }
  }
  if (phase === "off") return null;
  if (phase === "active") return <><div className="mb-5 h-5" aria-hidden="true" />{createPortal(
    <aside data-replay-control="" aria-label="Replay controls" className="replay-bar">
      <span>Replay on</span>
      <button onClick={() => stop.current?.(false)}>Discard</button>
      <button onClick={() => stop.current?.(true)}>Stop &amp; send</button>
    </aside>, document.body)}</>;
  if (phase !== "invite") return <p role="status" className="mb-4 text-sm text-mute">{{
    checking: "Checking replay availability…", unavailable: "Replay unavailable. Nothing was recorded.",
    sending: "Sending your replay…", sent: "Thank you. Replay sent and recording stopped.",
    discarded: "Replay stopped. Nothing was sent.", failed: "Replay stopped. We couldn’t confirm delivery.",
  }[phase]}</p>;
  return <div data-replay-control="" className="mb-5 text-sm">
    <button className="text-accentInk underline underline-offset-4" onClick={() => dialog.current?.showModal()}>
      Help improve this page
    </button>
    <dialog className="replay-choice" ref={dialog} aria-labelledby="replay-question">
      <h2 className="font-display text-2xl" id="replay-question">Share a page replay?</h2>
      <p>This is optional. For up to five minutes on this page, Doyel Labs can map pointer movement, clicks, product links and scrolling to improve the site.</p>
      <p>Only the owner can review this activity and click heatmaps over a copy of our public page. Cloudflare stores the replay with device type, operating system and approximate country and region for up to 14 days. No screen images, page text, typing, form data or audio.</p>
      <p>It sends when you choose Stop &amp; send, hide or close the tab, resize it substantially or reach five minutes or 360 samples. Choose <strong>Discard</strong> before then to cancel. Opening a contact form discards it. Internal navigation can also discard it.</p>
      <p><strong>Optional for adults.</strong> Choose “Allow linked visit” to confirm you’re 18 or older and send this replay when you click through to RouteWage, ConnectionLoop or BAI Desk. A one-use code lets you share up to five more minutes on that public site. We ask there again. Declining there keeps your first replay separate. No apps, forms or purchases are recorded.</p>
      <a className="text-accentInk underline" href="/legal/privacy/">Privacy policy</a>
      <div className="mt-5 flex flex-wrap gap-3">
        <button onClick={() => { dialog.current?.close(); setPhase("off"); }}>No thanks</button>
        <button onClick={event => { if (event.isTrusted) { dialog.current?.close(); void accept(); } }}>Allow this replay</button>
        <button onClick={event => { if (event.isTrusted) { dialog.current?.close(); void accept(true); } }}>Allow linked visit</button>
      </div>
    </dialog>
  </div>;
}
