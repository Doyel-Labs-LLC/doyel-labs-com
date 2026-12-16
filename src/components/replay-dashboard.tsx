"use client";

import { useEffect, useRef, useState } from "react";
import type { AnalyticsPreset } from "@/lib/analytics-contract";
import { isReplayReport, pages, zones, productKeys, type Frame, type Replay, type ReplayReport } from "@/lib/replays";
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
    <p className="note">Opt-in visits to Home and Work · Up to 14 days · Owner only. Playback reconstructs movement on a simplified page map. Replays close after ten minutes or when you leave this tab.</p>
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
  const {clip} = row;
  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => setTick(t => Math.min(clip.duration,t+speed)),100);
    return () => window.clearInterval(id);
  },[running, speed, clip.duration]);
  const end = tick >= clip.duration;
  useEffect(() => { if (end) setRunning(false); }, [end]);
  const frame = clip.frames.reduce((last,item) => item[0] <= tick ? item : last, clip.frames[0]);
  const offset = frame[4] / 1000 * (1000-clip.view);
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
      ? `${cohort.length} matching ${row.device.toLowerCase()} replay${cohort.length===1?"":"s"} on ${pages[clip.page]}. Positions are approximate. Brighter spots indicate more clicks.`
      : row.os + " · " + place(row) + " · " + date.format(row.hour*3600000) + " UTC"}</p>
    <div className={"replay-stage" + (row.device==="Mobile" ? " narrow" : "") + (running ? " running" : "")}>
      <div className="replay-sheet" style={{height:heat?"100%":100000/clip.view+"%",top:heat?0:-offset/clip.view*100+"%"}}>
        {clip.boxes.map(([id,x,y,w,h]) =>
          <div key={id} className="replay-zone" style={{left:x/10+"%",top:y/10+"%",width:w/10+"%",height:h/10+"%"}}>
            {zones[id]}
          </div>)}
      </div>
      {heat ? <Heat rows={cohort} /> :
        frame[1] !== "scroll" && <span className={"replay-pointer " + (frame[1]==="click" && tick-frame[0]<7 ? "tap" : "")}
          style={{left:frame[2]+"%",top:frame[3]+"%"}} />}
    </div>
    {!heat && <>
      <div className="spread mt-3">
        <button className="action" onClick={()=>{ if(end) setTick(0); setRunning(!running); }}>{running?"Pause":end?"Play again":"Play"}</button>
        <b>{time(tick)} / {time(clip.duration)}</b>
        <select aria-label="Playback speed" value={speed} onChange={e=>setSpeed(Number(e.target.value))}>
          {[1,2,4].map(v=><option key={v} value={v}>{v}×</option>)}
        </select>
      </div>
      <input aria-label="Replay position" type="range" min={0} max={clip.duration} value={tick} onChange={e=>seek(Number(e.target.value))} />
      <p className="note">Scroll position {Math.round(frame[4]/10)}% · {frame[5] ? zones[frame[5]] + " link" : frame[1]}</p>
      <div className="replay-events">
        {clicks(row).map((f:Frame,i) => <button className="export" key={i} onClick={()=>seek(f[0])}>
          {time(f[0])} · {f[5] ? zones[f[5]] : "Click"}
        </button>)}
      </div>
    </>}
  </section>;
}

function Heat({rows}: {rows:Replay[]}) {
  const bins = new Map<number, {x:number;y:number;total:number}>();
  for (const {clip} of rows) {
    for (const [,kind,x,y,scroll] of clip.frames) {
      if (kind !== "click") continue;
      const left = Math.round(x/4)*4;
      const top = Math.round((scroll*(1000-clip.view)/1000 + y*clip.view/100)/20)*2;
      const key = top * 101 + left;
      const bin = bins.get(key) ?? {x:left,y:top,total:0};
      bin.total++;
      bins.set(key,bin);
    }
  }
  const peak = Math.max(1,...Array.from(bins.values(),b=>b.total));
  return bins.size ? <>{Array.from(bins,([key,b]) => <span className="heat-point" key={key} title={b.total + " clicks"}
    style={{left:b.x+"%",top:b.y+"%",opacity:0.38+0.62*b.total/peak}} />)}</> :
    <span className="heat-empty">No clicks in these replays</span>;
}
