"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { AnalyticsPreset } from "@/lib/analytics-contract";
import { isReplayReport, pages, zones, productKeys, type Frame, type Replay, type ReplayReport } from "@/lib/replays";
import { backdropFor, positionAt, project, timeline, type Backdrop } from "@/lib/replay-view";
import { Facets } from "./report-tools";

const labels = new Intl.DisplayNames(["en"], {type:"region"});
const date = new Intl.DateTimeFormat("en-US",{month:"short",day:"numeric",hour:"numeric",timeZone:"UTC"});
const place = (row: Replay) => [row.region === "?" ? "" : row.region,
  row.country === "?" ? "" : labels.of(row.country)].filter(Boolean).join(", ") || "Unknown location";
const time = (tick:number) => Math.floor(tick / 600) + ":" + String(Math.floor(tick / 10) % 60).padStart(2,"0");
const clicks = (row: Replay) => row.clip.frames.filter(f => f[1] === "click");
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
    <p className="note">Opt-in visits to Home and Work · Up to 14 days · Owner only. Playback and heatmaps use a copy of the public page. Positions are approximate. Replays close after ten minutes or when you leave this tab.</p>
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
  const [selected,setSelected] = useState(0);
  const list = rows.filter(r =>
    (!filter.page || filter.page === pages[r.clip.page]) &&
    (!filter.device || filter.device === r.device) && (!filter.os || filter.os === r.os) &&
    (!filter.place || filter.place === place(r)) &&
    (!filter.product || clicks(r).some(f => f[5] && zones[f[5]] === filter.product)));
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
        change:value => change({...filter,[key]:value})}))} reset={() => change(blank)} />
    </div>
    <p className="selection">{list.length ? list.length + " shared " + (list.length === 1 ? "replay" : "replays") : "No shared replays match these filters."}</p>
    {current && <div className="replay-desk">
      <div className="replay-list" role="group" aria-label="Select a replay">
        {list.map((row,i) => <button key={rows.indexOf(row)} aria-pressed={i===selected} onClick={() => setSelected(i)}>
          <span className="spread"><b>{pages[row.clip.page]} · {time(row.clip.duration)}</b> {date.format(row.hour*3600000)} UTC</span>
          <span>{row.device} · {row.os} · {clicks(row).length} clicks</span>
          <span>{place(row)}</span>
        </button>)}
      </div>
      <Player key={rows.indexOf(current)} row={current}
        cohort={list.filter(r=>r.clip.page === current.clip.page && r.device === current.device)} />
    </div>}
  </>;
}

function Player({row,cohort}: {row:Replay; cohort:Replay[]}) {
  const [tick,setTick] = useState(0);
  const [speed,setSpeed] = useState(1);
  const [running,setRunning] = useState(false);
  const [heat,setHeat] = useState(false);
  const [failed,setFailed] = useState(false);
  const {clip} = row;
  const layout = useMemo(()=>backdropFor(clip),[clip]);
  const track = useMemo(()=>timeline(clip,layout),[clip,layout]);
  const events = useMemo(()=>clicks(row),[row]);
  const src = "/media/replay/"+layout.file;
  const aspect = layout.width / (layout.height * clip.view/1000);
  const end = tick >= clip.duration;
  useEffect(() => {
    if (!running) return;
    if (end) {setRunning(false); return;}
    let last = performance.now();
    const id = window.setInterval(()=>{
      const now = performance.now();
      const advance = (now-last)*speed/100;
      last = now;
      setTick(t=>Math.min(clip.duration,t+advance));
    },1000/30);
    return ()=>window.clearInterval(id);
  },[running,end,speed,clip.duration]);
  const {frame,scroll,pointer} = positionAt(track,tick);
  const tap = frame[1]==="click" && tick-frame[0]<6;
  function seek(t:number) {setRunning(false); setTick(t);}
  return <section className="paper replay-player" aria-label="Replay player">
    <div className="spread">
      <h3 className="font-display">{pages[clip.page]} · {row.device}</h3>
      <div className="place-switch">
        <button aria-pressed={!heat} onClick={()=>setHeat(false)}>Playback</button>
        <button aria-pressed={heat} onClick={()=>{setRunning(false);setHeat(true);}}>Click heatmap</button>
      </div>
    </div>
    <p className="note my-3">{heat
      ? `${cohort.length} matching ${row.device.toLowerCase()} replay${cohort.length===1?"":"s"} on ${pages[clip.page]}. Scroll to explore. Brighter spots indicate more clicks.`
      : row.os + " · " + place(row) + " · " + date.format(row.hour*3600000) + " UTC"}</p>
    {failed ? <p role="alert">Page preview unavailable. Refresh to try again.</p> :
      heat ? <div className="replay-heat" role="region" tabIndex={0} aria-label="Scroll through click heatmap">
        <div className="heat-sheet" style={{maxWidth:layout.width}}>
          <img alt="" src={src} width={layout.width} height={layout.height} onError={()=>setFailed(true)} />
          <Heat rows={cohort} layout={layout} />
        </div>
      </div> :
      <div className="replay-stage" style={{aspectRatio:String(aspect),maxWidth:Math.min(1000,aspect*70)+"vh"}}>
        <img className="replay-sheet" alt={pages[clip.page]+" page reconstruction"} src={src}
          width={layout.width} height={layout.height} draggable={false} onError={()=>{setRunning(false);setFailed(true);}}
          style={{transform:"translateY("+(-scroll/10)+"%)"}} />
        <div className="replay-masthead" style={{aspectRatio:layout.width+"/"+layout.header}} aria-hidden="true">
          <img alt="" src={src} width={layout.width} height={layout.height} draggable={false} />
        </div>
        {pointer && <span className={"replay-pointer"+(tap?" tap":"")} aria-hidden="true"
          style={{left:pointer.x+"%",top:pointer.y+"%"}}>
          <svg width="25" height="31" viewBox="0 0 25 31" fill="#102e32" stroke="white" strokeWidth="2" strokeLinejoin="round">
            <path d="M2 2 22 17 13 18 18 27 13 29 8 20 2 26Z"/>
          </svg>
        </span>}
      </div>}
    {!heat && !failed && <>
      <div className="spread mt-3">
        <button className="action" onClick={()=>{ if(end) setTick(0); setRunning(!running); }}>{running?"Pause":end?"Play again":"Play"}</button>
        <b>{time(tick)} / {time(clip.duration)}</b>
        <select aria-label="Playback speed" value={speed} onChange={e=>setSpeed(Number(e.target.value))}>
          {[1,2,4].map(v=><option key={v} value={v}>{v}×</option>)}
        </select>
      </div>
      <input aria-label="Replay position" aria-valuetext={time(tick)} type="range" min={0} max={clip.duration} value={Math.floor(tick)} onChange={e=>seek(Number(e.target.value))} />
      <p className="note">Scroll position {Math.round(frame[4]/10)}% · {frame[5] ? zones[frame[5]] + " link" : frame[1]}</p>
      <div className="replay-events">
        {events.map((f:Frame,i) => <button className="export" key={i} onClick={()=>seek(f[0])}>
          {time(f[0])} · {f[5] ? zones[f[5]] : "Click"}
        </button>)}
      </div>
    </>}
  </section>;
}

function Heat({rows,layout}: {rows:Replay[];layout:Backdrop}) {
  const bins = new Map<string, {x:number;y:number;total:number}>();
  for (const row of rows) {
    for (const frame of clicks(row)) {
      const {x,y} = project(row.clip,layout,frame);
      const key = Math.round(x/3)+":"+Math.round(y*layout.height/layout.width/3);
      const bin = bins.get(key) ?? {x:0,y:0,total:0};
      bin.total++;
      bin.x += (x-bin.x)/bin.total;
      bin.y += (y-bin.y)/bin.total;
      bins.set(key,bin);
    }
  }
  const peak = Math.max(1,...Array.from(bins.values(),b=>b.total));
  return bins.size ? <>{Array.from(bins,([key,b]) => <span className="heat-point" key={key} title={b.total + (b.total===1?" click":" clicks")}
    style={{left:b.x+"%",top:b.y+"%",opacity:0.45+0.55*b.total/peak}} />)}</> :
    <span className="heat-empty">No clicks in these replays</span>;
}
