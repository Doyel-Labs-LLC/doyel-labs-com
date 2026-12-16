// Public marketing sites only. There is no replay on normal visits.
(() => {
  "use strict";
  const match = /^#dl-visit=([0-9a-f-]{36})$/.exec(location.hash);
  if (!match) return;
  history.replaceState(history.state, "", location.pathname + location.search);
  const site = {
    "https://routewage.com":"wage",
    "https://connectionloop.app":"loop",
    "https://baidesk.app":"desk"
  }[location.origin];
  const blocked = () => navigator.doNotTrack === "1" || navigator.globalPrivacyControl === true ||
    window.top !== window.self || !!location.search;
  if (!site || blocked() || location.pathname !== "/") return;
  const route = () => site === "wage" ? new Map([
    ["/","wage"],["/pricing","pricing"],["/how-it-works","how"],["/compliance","compliance"],["/about","about"]
  ]).get(location.pathname) : location.pathname === "/" ? site : undefined;
  const privateArea = 'form,input,select,textarea,iframe,[contenteditable],[role="textbox"],[role="dialog"],dialog[open]';
  const unsafe = () => blocked() || !route() || Array.from(document.querySelectorAll(privateArea)).some(el =>
    !(site === "desk" && el.closest('#accessModal[aria-hidden="true"]') && !el.closest("#accessModal").classList.contains("is-open") && getComputedStyle(el.closest("#accessModal")).visibility==="hidden"));
  const url = site === "loop" ? "https://doyel-labs.com/api/analytics/replay/journey/" : "/api/linked-visit";
  const post = (code,steps,signal) => fetch(url,{
    method:"POST", headers:{"Content-Type":"application/json"},credentials:"omit",referrerPolicy:"no-referrer",
    redirect:"error", cache:"no-store", keepalive:!!steps, signal,
    body:JSON.stringify({consent:"journey-v1",code,steps})
  });

  function invite() {
    if (unsafe() || document.hidden) return;
    const bar = document.createElement("aside");
    bar.className="dl-visit";
    bar.setAttribute("aria-label","Optional linked visit");
    document.body.append(bar);
    function show(message) {
      const text=document.createElement("span");
      text.setAttribute("role","status");
      text.textContent=message;
      bar.replaceChildren(text);
    }
    function button(label,action) {
      const btn=document.createElement("button");
      btn.textContent=label;
      btn.type="button";
      btn.onclick=e=>{ if(e.isTrusted) action(); };
      bar.append(btn);
    }
    show("Share this public visit with Doyel Labs? By choosing Share linked visit, you confirm you’re 18 or older. Link up to 5 minutes of pointer movement, scrolling and clicks here to your first replay. Owner only, up to 14 days. No typing, forms or screen capture. Sends when you leave, hide or substantially resize the page, open an access form, or reach the limit. Discard before then to cancel.");
    const policy=document.createElement("a");
    policy.href=site==="loop"?"/legal/privacy.html":site==="desk"?"/privacy.html":"/privacy";
    policy.textContent="Privacy";
    bar.append(policy);
    const pending=new AbortController();
    const cancel=()=>{pending.abort();bar.remove();};
    const timeout=setTimeout(cancel,120000);
    const guard=new MutationObserver(()=>{if(unsafe() || route()!==site) cancel();});
    guard.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:["aria-hidden","open","role"]});
    pending.signal.onabort=()=>{clearTimeout(timeout);guard.disconnect();};
    document.addEventListener("visibilitychange",()=>{if(document.hidden)cancel();},{signal:pending.signal});
    window.addEventListener("pagehide",cancel,{signal:pending.signal});
    button("No thanks",cancel);
    button("Share linked visit",async()=>{
      if (unsafe() || route()!==site || document.hidden) return cancel();
      show("Checking availability…");
      button("Cancel",cancel);
      try {
        const signal=AbortSignal.any([pending.signal,AbortSignal.timeout(6500)]);
        for(let n=0;n<3;n++){
          if (unsafe() || signal.aborted) break;
          const response=await post(match[1],undefined,signal);
          if(response.status===409 && n<2) {
            await new Promise(resolve=>setTimeout(resolve,500*(n+1)));
            continue;
          }
          if(!response.ok) break;
          const {upload}=await response.json();
          if(!/^[0-9a-f-]{36}$/.test(upload) || signal.aborted || unsafe() || document.hidden || route()!==site) break;
          pending.abort();
          record(upload,bar,show,button);
          return;
        }
      } catch { /* Never retry a network failure or ambiguous claim. */ }
      if(!pending.signal.aborted) {
        pending.abort();
        show("Linked replay unavailable. Nothing recorded here.");
        setTimeout(()=>bar.remove(),4000);
      }
    });
  }
  function record(code,bar,show,button) {
    const session=new AbortController();
    const opts={capture:true,passive:true,signal:session.signal};
    const width=innerWidth;
    const start=performance.now();
    const clamp=(v,max=1000)=>Math.max(0,Math.min(max,Math.round(v)));
    const ticks=()=>clamp((performance.now()-start)/100,3000);
    const steps=[];
    let pageStart=0, height=0, count=0, sampled=-2;
    const scroll=()=>clamp(scrollY/Math.max(1,height-innerHeight)*1000);
    function openPage() {
      height=document.documentElement.scrollHeight;
      const boxes=[];
      for(const [key,selector] of [["hero","main section"],["footer","footer"]]){
        const b=document.querySelector(selector)?.getBoundingClientRect();
        if (!b?.width || !b.height) continue;
        const x=clamp(b.left/innerWidth*1000,999), y=clamp((b.top+scrollY)/height*1000,999);
        boxes.push([key,x,y,Math.max(1,clamp(b.width/innerWidth*1000,1000-x)),Math.max(1,clamp(b.height/height*1000,1000-y))]);
      }
      steps.push({consent:"replay-v1", page:route(), view:Math.max(1,clamp(innerHeight/height*1000)),
        boxes:boxes.length?boxes:[["content",0,0,1000,1000]],frames:[[0,"scroll",0,0,scroll(),null]],duration:1});
      count++;
    }
    function seal() {
      const clip=steps.at(-1);
      clip.duration=Math.max(1,ticks()-pageStart,clip.frames.at(-1)[0]);
      if(clip.frames.length===1) {
        clip.frames.push([clip.duration,"scroll",0,0,clip.frames[0][4],null]);
        count++;
      }
      pageStart+=clip.duration;
    }
    function stop(send) {
      if(session.signal.aborted) return;
      session.abort();
      observer.disconnect();
      clearTimeout(timer);
      seal();
      if(send && !unsafe() && pageStart<=3000 && count<=360) {
        show("Sending replay…");
        const result=message=>{show(message);setTimeout(()=>bar.remove(),3500);};
        void post(code,steps).then(r=>result(r.status===202?"Replay sent.":"Replay delivery unconfirmed."))
          .catch(()=>result("Replay delivery unconfirmed."));
      } else bar.remove();
      steps.length=0;
    }
    function change() {
      if(session.signal.aborted) return;
      if(unsafe()) return stop(false);
      if(route()===steps.at(-1).page) return;
      if(count>=357 || steps.length>=8 || ticks()>=2998) return stop(true);
      seal();
      openPage();
    }
    function capture(event) {
      if (!event.isTrusted || session.signal.aborted || bar.contains(event.target)) return;
      if (event.target instanceof Element && event.target.closest(privateArea)) return stop(false);
      if(unsafe()) return stop(false);
      if(route()!==steps.at(-1).page) return;
      const now=ticks(),click=event.type==="click";
      if(!click && now-sampled<2) return;
      const clip=steps.at(-1);
      const time=Math.max(0,now-pageStart);
      let action=null;
      if(event.type==="scroll"){
        if(event.target!==document || clip.frames.at(-1)[4]===scroll()) return;
        clip.frames.push([time,"scroll",0,0,scroll(),null]);
      } else {
        if(!(event instanceof MouseEvent) || (click && (event.detail===0 || event.button!==0))) return;
        if(click && event.target instanceof Element) {
          const el=event.target;
          if(site==="wage" && el.closest('a[href="/pricing"]')) action="price";
          if(site==="wage" && el.closest('a[href="/contact"]')) action="access";
          if(site==="desk" && el.closest("[data-download],[data-download-link]")) action="access";
          if(site==="loop" && el.closest('a[href="#get"]')) action="getApp";
        }
        clip.frames.push([time,click?"click":"move",clamp(event.clientX/innerWidth*100,100),
          clamp(event.clientY/innerHeight*100,100),scroll(),action]);
      }
      sampled=now;
      count++;
      if(action==="access" || count>=360 || now>=3000) stop(true);
    }
    openPage();
    const observer=new MutationObserver(change);
    const timer=setTimeout(()=>stop(true),300000);
    observer.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:["aria-hidden","open","role","contenteditable"]});
    for(const name of ["click","scroll","pointermove"]) document.addEventListener(name,capture,opts);
    document.addEventListener("visibilitychange",()=>{if(document.hidden)stop(true);},opts);
    window.addEventListener("pagehide",()=>stop(true),opts);
    window.addEventListener("resize",()=>{if(Math.abs(innerWidth-width)>40)stop(true);},opts);
    show("Linked replay on");
    button("Discard",()=>stop(false));
    button("Stop & send",()=>stop(true));
  }
  if (document.readyState==="loading") document.addEventListener("DOMContentLoaded",invite,{once:true});
  else invite();
})();
