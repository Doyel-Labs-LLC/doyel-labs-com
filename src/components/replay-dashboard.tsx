"use client";

import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { AnalyticsPreset } from "@/lib/analytics-contract";
import { destinations, type Destination, isReplayReport, pages, zones, productKeys, type Frame, type Replay, type ReplayReport } from "@/lib/replays";
import { backdropFor, heatSpots, positionAt, skipIdleTime, timeline, type Backdrop } from "@/lib/replay-view";
import { Facets } from "./report-tools";

const labels = new Intl.DisplayNames(["en"], {type:"region"});
const date = new Intl.DateTimeFormat("en-US",{month:"short",day:"numeric",hour:"numeric",timeZone:"UTC"});
const place = (row: Replay) => [row.region === "?" ? "" : row.region,
  row.country === "?" ? "" : labels.of(row.country)].filter(Boolean).join(", ") || "Unknown location";
const time = (tick:number) => Math.floor(tick / 600) + ":" + String(Math.floor(tick / 10) % 60).padStart(2,"0");
const clicks = (row: Replay) => row.clip.frames.filter(f => f[1] === "click");
const clickCount = (count:number, prefix="") => count + " " + prefix + (count===1 ? "click" : "clicks");
const pathOf = (row:Replay)=>[row.clip,...(row.steps??[])];
const blank = {page:"", device:"", os:"", place:"", product:""};

export function ReplayDashboard({period}: {period: AnalyticsPreset}) {
  const [state,setState] = useState<"closed"|"loading"|"error"|ReplayReport>("closed");
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => { active.current?.abort(); active.current = null; },[]);
  useEffect(() => {
    if (typeof state !== "object") return;
    const timeout = setTimeout(() => setState("closed"), 10 * 60000);
    return () => clearTimeout(timeout);
  },[state]);
  async function load() {
    const controller = new AbortController();
    active.current = controller;
    const timeout = setTimeout(() => controller.abort(), 15000);
    setState("loading");
    try {
      const response = await fetch("/api/admin/analytics/replays/?period=" + period, {
        credentials:"same-origin", cache:"no-store", redirect:"error", signal:controller.signal,
        headers:{Accept:"application/json"},
      });
      if (!response.ok || !response.headers.get("Content-Type")?.includes("application/json")) throw Error();
      const body: unknown = await response.json();
      if (active.current === controller) setState(isReplayReport(body) ? body : "error");
    } catch {
      if (active.current === controller) setState("error");
    } finally { clearTimeout(timeout); }
  }
  return <section className="chapter" id="replays" aria-labelledby="replays-title">
    <div className="spread">
      <h2 className="font-display" id="replays-title">Session replays</h2>
      {typeof state === "object" ? <button className="export" onClick={() => setState("closed")}>Close replays</button> :
        <button className="action" disabled={state === "loading"} onClick={load}>
          {state === "loading" ? "Opening replays…" : "Review replays"}
        </button>}
    </div>
    <p className="note">Opt-in visits starting on Home and Work · Up to 14 days · Owner only. Playback and heatmaps use a copy of the public page. Positions are approximate. Replays close after ten minutes or when you leave this tab.</p>
    {state === "error" && <p role="alert">Replays are unavailable. Check your sign-in or try again in a minute.</p>}
    {typeof state === "object" && <>
      {!state.enabled && <p className="selection">Replay collection is switched off.</p>}
      {state.limited && <p className="note">Showing the 40 most recent recordings by hour. Filters apply to this selection.</p>}
      {state.rows.length ? <Library rows={state.rows} /> :
        <p className="selection">No shared replays in this date range. Visitors choose whether to participate.</p>}
    </>}
  </section>;
}

function Library({rows}: {rows:Replay[]}) {
  const [filter,setFilter] = useState(blank);
  const [linked,setLinked] = useState(false);
  const [selected,setSelected] = useState(0);
  const matches = rows.filter(r =>
    (!filter.page || filter.page === pages[r.clip.page]) &&
    (!filter.device || filter.device === r.device) && (!filter.os || filter.os === r.os) &&
    (!filter.place || filter.place === place(r)) &&
    (!filter.product || clicks(r).some(f => f[5] && zones[f[5]] === filter.product)));
  const list = linked ? matches.filter(r=>r.steps) : matches;
  const current = list[selected];
  const options: [keyof typeof blank,string,string[]][] = [
    ["page","Page",rows.map(r=>pages[r.clip.page])],["product","Product clicked",productKeys.map(key=>zones[key])],
    ["device","Device",rows.map(r=>r.device)],["os","Operating system",rows.map(r=>r.os)],
    ["place","Approximate location",rows.map(place)],
  ];
  function change(next: typeof blank) { setSelected(0); setFilter(next); }
  return <>
    <div className="replay-filter">
      <Facets filters={options.map(([key,title,values]) => ({title,value:filter[key],options:values,
        change:value => change({...filter,[key]:value})}))} reset={() => {change(blank);setLinked(false);}} />
    </div>
    <JourneySummary rows={matches} linked={linked} toggle={()=>{setLinked(!linked);setSelected(0);}} />
    <p className="selection">{list.length ? list.length + " shared " + (list.length === 1 ? "replay" : "replays") : "No shared replays match these filters."}</p>
    {current && <div className="replay-desk">
      <div className="replay-list" role="group" aria-label="Select a replay">
        {list.map((row,i) => <button key={rows.indexOf(row)} aria-pressed={i===selected} onClick={() => setSelected(i)}>
          <span className="spread"><b>{pages[row.clip.page]} · {time(pathOf(row).reduce((total,c)=>total+c.duration,0))}</b> {date.format(row.hour*3600000)} UTC</span>
          <span>{row.device} · {row.os} · {clickCount(pathOf(row).reduce((n,c)=>n+c.frames.filter(f=>f[1]==="click").length,0))}</span>
          <span>{place(row)}</span>
          {row.steps && <b>→ {pages[row.steps[0].page]} · {row.steps.length+1} pages</b>}
        </button>)}
      </div>
      <Player key={rows.indexOf(current)} row={current}
        cohort={list.filter(r=>r.device === current.device)} />
    </div>}
  </>;
}

function JourneySummary({rows,linked,toggle}:{rows:Replay[];linked:boolean;toggle:()=>void}) {
  return <section className="paper journey-report" aria-label="Product journeys">
    <div className="spread">
      <h3 className="font-display">Product journeys</h3>
      <button className="export" aria-pressed={linked} onClick={toggle}>Linked visits only</button>
    </div>
    <p className="note">Shared replays in this selection. Each row counts visits with a product click, a second opt-in with a saved replay, then a goal click. Gaps can reflect consent. A click does not confirm a sign-up or download.</p>
    <div className="journey-products">
      {(Object.keys(destinations) as Destination[]).map(site=>{
        const clicked=rows.filter(r=>clicks(r).some(f=>f[5]===site));
        const joined=clicked.filter(r=>r.steps && r.clip.frames.at(-1)?.[5]===site);
        const action=destinations[site].goal;
        const goals=joined.filter(r=>r.steps?.some(c=>c.frames.some(f=>f[5]===action)));
        return <section key={site}>
          <h4>{zones[site]}</h4>
          <div className="spread">Clicked through <b>{clicked.length}</b></div>
          <div className="spread">Linked replay <b>{joined.length}</b></div>
          <div className="spread">{zones[action]} <b>{goals.length}</b></div>
        </section>;
      })}
    </div>
  </section>;
}

function Player({row:source,cohort:library}: {row:Replay; cohort:Replay[]}) {
  const [step,setStep]=useState(0);
  const path=useMemo(()=>pathOf(source),[source]);
  const clip=path[step];
  const row=useMemo(()=>({...source,clip}),[source,clip]);
  const cohort=useMemo(()=>library.flatMap(r=>pathOf(r).filter(c=>c.page===clip.page).map(c=>({...r,clip:c}))),[library,clip]);
  const [tick,setTick] = useState(0);
  const [speed,setSpeed] = useState(1);
  const [running,setRunning] = useState(false);
  const [heat,setHeat] = useState(false);
  const [failed,setFailed] = useState(false);
  const [expanded,setExpanded] = useState(false);
  const [skip,setSkip] = useState(false);
  const [solo,setSolo] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const panel = useRef<HTMLElement>(null);
  const layout = useMemo(()=>backdropFor(clip,row.device),[clip,row.device]);
  const track = useMemo(()=>timeline(clip,layout),[clip,layout]);
  const events = useMemo(()=>clicks(row),[row]);
  const gaps = useMemo(()=>clip.frames.some(([t],i)=>(clip.frames[i+1]?.[0]??clip.duration)-t>30),[clip]);
  const src = "/media/replay/"+layout.file;
  const aspect = layout.width / (layout.height * clip.view/1000);
  const end = tick >= clip.duration;
  useEffect(() => {
    if (!running) return;
    if (end) {
      if(step+1<path.length) { setStep(step+1); setTick(0); }
      else setRunning(false);
      return;
    }
    let last = performance.now();
    const id = window.setInterval(()=>{
      const now = performance.now();
      const advance = (now-last)*speed/100;
      last = now;
      setTick(t=>Math.min(clip.duration,(skip ? skipIdleTime(clip,t) : t)+advance));
    },1000/30);
    return ()=>window.clearInterval(id);
  },[running,end,speed,clip,skip,step,path.length]);
  const {frame,scroll,pointer} = positionAt(track,tick);
  const tap = frame[1]==="click" && tick-frame[0]<6;
  const upcoming = events.findIndex(f=>f[0]>tick);
  const current = (upcoming<0 ? events.length : upcoming)-1;
  const previous = current>=0 && events[current][0]===tick ? current-1 : current;
  const seek = useCallback((t:number)=>{setRunning(false); setTick(t);},[]);
  function toggle() {
    if(end) {setStep(step+1<path.length?step+1:0);setTick(0);}
    setRunning(!running);
  }
  useEffect(()=>{
    if (expanded) dialog.current?.showModal();
  },[expanded]);
  function resize() {
    if (expanded) {dialog.current?.close(); return;}
    if (panel.current) panel.current.style.minHeight = panel.current.offsetHeight+"px";
    setExpanded(true);
  }
  const selected = solo ? [row] : cohort;
  const view = <>
    <div className="spread replay-top">
      <h3 className="font-display">{pages[clip.page]} · {row.device}</h3>
      <div className="place-switch">
        <button aria-pressed={!heat} onClick={()=>setHeat(false)}>Playback</button>
        <button aria-pressed={heat} onClick={()=>{setRunning(false);setHeat(true);}}>Click heatmap</button>
      </div>
      <button className="export resize-replay" onClick={resize}>
        <svg width="16" height="16" viewBox="0 0 20 20" stroke="currentColor" strokeWidth="1.8" fill="none" aria-hidden="true">
          <path d={expanded?"M2 7h5V2m6 0v5h5M2 13h5v5m6 0v-5h5":"M2 7V2h5m6 0h5v5M2 13v5h5m6 0h5v-5"}/>
        </svg>{expanded?"Exit expanded view":"Expand"}
      </button>
    </div>
    {path.length>1 && <div className="journey-path" role="group" aria-label="Journey pages">
      {path.map((part,i)=><button className="export" key={i} aria-pressed={step===i}
        onClick={()=>{setStep(i);seek(0);setFailed(false);}}>
        {i+1} · {pages[part.page]} · {time(part.duration)}
      </button>)}
    </div>}
    <div className="spread replay-info">
      <p className="note">{heat
        ? selected.length+" "+(solo?"selected":"matching")+" "+row.device.toLowerCase()+" replay"+(selected.length===1?"":"s")+" · Brighter spots indicate more clicks."
        : row.os + " · " + place(row) + " · " + date.format(row.hour*3600000) + " UTC"}</p>
      {heat && cohort.length>1 && <select aria-label="Heatmap scope" value={solo?"one":"all"} onChange={e=>setSolo(e.target.value==="one")}>
        <option value="all">All matching replays</option><option value="one">This replay only</option>
      </select>}
    </div>
    {failed ? <p role="alert">Page preview unavailable. Refresh to try again.</p> :
      heat ? <Heat key={step+(solo?"one":"all")} rows={selected} layout={layout} onError={()=>setFailed(true)} /> :
      <div className="replay-review">
        <div className="replay-viewer">
          <div className="replay-stage" style={{aspectRatio:String(aspect),maxWidth:expanded
            ? "calc(max(280px, 100dvh - 245px) * "+aspect+")" : aspect*70+"vh"}}>
            <img className="replay-sheet" alt={pages[clip.page]+" page reconstruction"} src={src}
              width={layout.width} height={layout.height} draggable={false} onError={()=>{setRunning(false);setFailed(true);}}
              style={{transform:"translateY("+(-scroll/10)+"%)"}} />
            {layout.header>0 && <div className="replay-masthead" style={{aspectRatio:layout.width+"/"+layout.header}} aria-hidden="true">
              <img alt="" src={src} width={layout.width} height={layout.height} draggable={false} />
            </div>}
            {pointer && <span className={"replay-pointer"+(tap?" tap":"")} aria-hidden="true"
              style={{left:pointer.x+"%",top:pointer.y+"%"}}>
              <svg width="25" height="31" viewBox="0 0 25 31" fill="#102e32" stroke="white" strokeWidth="2" strokeLinejoin="round">
                <path d="M2 2 22 17 13 18 18 27 13 29 8 20 2 26Z"/>
              </svg>
            </span>}
          </div>
          <div className="replay-track">
            <input aria-label="Replay position" aria-valuetext={time(tick)} type="range" min={0} max={clip.duration} value={Math.floor(tick)} onChange={e=>seek(Number(e.target.value))} />
            <Markers events={events} duration={clip.duration} />
          </div>
          <div className="replay-transport">
            <button className="action" onClick={toggle}>{running?"Pause":end?(step+1<path.length?"Next page":"Play again"):"Play"}</button>
            <button className="export" aria-label="Previous click" title="Previous click" disabled={previous<0} onClick={()=>seek(events[previous][0])}>
              <svg width="18" height="18" viewBox="0 0 18 18" fill="currentColor" aria-hidden="true"><path d="M3 3h2v12H3zm12 0L6 9l9 6Z"/></svg>
            </button>
            <button className="export" aria-label="Next click" title="Next click" disabled={upcoming<0} onClick={()=>seek(events[upcoming][0])}>
              <svg width="18" height="18" viewBox="0 0 18 18" fill="currentColor" aria-hidden="true"><path d="M13 3h2v12h-2zM3 3l9 6-9 6Z"/></svg>
            </button>
            <b>{time(tick)} / {time(clip.duration)}</b>
            {gaps && <button className="export" aria-pressed={skip} onClick={()=>setSkip(!skip)} title="Shorten pauses over three seconds">Skip idle time</button>}
            <select aria-label="Playback speed" value={speed} onChange={e=>setSpeed(Number(e.target.value))}>
              {[0.5,1,2,4].map(v=><option key={v} value={v}>{v}×</option>)}
            </select>
          </div>
          <p className="note mt-2">Scroll position {Math.round(scroll*100/Math.max(1,1000-clip.view))}% · {frame[5] ? zones[frame[5]] + " link" : frame[1]}</p>
        </div>
        <Events events={events} active={current} seek={seek}/>
      </div>}
  </>;
  return <section className="paper replay-player" aria-label="Replay player" ref={panel}>
    {!expanded && view}
    <dialog className="replay-expanded" aria-label="Expanded replay" ref={dialog} onClose={()=>{
      setExpanded(false);
      if (panel.current) panel.current.style.minHeight="";
      requestAnimationFrame(()=>panel.current?.querySelector<HTMLButtonElement>(".resize-replay")?.focus({preventScroll:true}));
    }}>
      {expanded && view}
    </dialog>
  </section>;
}

const Markers = memo(function Markers({events,duration}:{events:Frame[];duration:number}) {
  return <div className="replay-marks" aria-hidden="true">
    {events.map(([at],i)=><i key={i} style={{left:100*at/duration+"%"}} />)}
  </div>;
});

const Events = memo(function Events({events,active,seek}:{events:Frame[];active:number;seek:(tick:number)=>void}) {
  const list = useRef<HTMLDivElement>(null);
  useEffect(()=>{
    const box = list.current;
    const el = box?.children[active] as HTMLElement|undefined;
    if (!box || !el) return;
    if (el.offsetTop<box.scrollTop || el.offsetTop+el.offsetHeight>box.scrollTop+box.clientHeight)
      box.scrollTop = el.offsetTop-(box.clientHeight-el.offsetHeight)/2;
  },[active]);
  if (!events.length) return null;
  return <div className="replay-log">
    <div className="spread"><h4>Click history</h4><span>{active+1} of {events.length}</span></div>
    <div className="replay-events" ref={list}>
      {events.map((f,i) => <button className="export" key={i} aria-current={active===i?"step":undefined} onClick={()=>seek(f[0])}>
        <span>{time(f[0])}</span> · {f[5] ? zones[f[5]] : "Click"}
      </button>)}
    </div>
  </div>;
});

function Heat({rows,layout,onError}: {rows:Replay[];layout:Backdrop;onError:()=>void}) {
  const bins = useMemo(()=>heatSpots(rows,layout),[rows,layout]);
  const peak = bins[0]?.total ?? 1;
  const viewport = useRef<HTMLDivElement>(null);
  const [target,setTarget] = useState(-1);
  function jump(index:number) {
    const el = viewport.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight*bins[index].y/100-el.clientHeight/2;
    setTarget(index);
  }
  return <div className="replay-review">
    <div className="replay-heat" ref={viewport} role="region" tabIndex={0} aria-label="Scroll through click heatmap">
      <div className="heat-sheet" style={{maxWidth:layout.width}}>
        <img alt="" src={"/media/replay/"+layout.file} width={layout.width} height={layout.height} onError={onError} />
        {bins.length ? bins.map((b,i) => <span className={"heat-point"+(target===i?" chosen":"")} key={i} title={b.total + (b.total===1?" click":" clicks")}
          style={{left:b.x+"%",top:b.y+"%",opacity:target===i?1:0.45+0.55*b.total/peak}} />) :
          <span className="heat-empty">No clicks in these replays</span>}
      </div>
    </div>
    {bins.length>0 && <div className="replay-log">
      <div className="spread"><h4>Top click spots</h4><span>{clickCount(bins.reduce((n,b)=>n+b.total,0),"total ")}</span></div>
      <div className="replay-events">
        {bins.slice(0,10).map((b,i)=><button key={i} className="export" aria-pressed={target===i} onClick={()=>jump(i)}>
          <span>{i+1}</span> {b.label} <strong>{b.total}</strong>
        </button>)}
      </div>
    </div>}
  </div>;
}
