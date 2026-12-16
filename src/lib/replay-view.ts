import studio from "./replay-art.json";
import product from "./journey-art.json";
const art = {...studio,...product};
import { zones, type Box, type Clip, type Frame, type Replay } from "./replays";

export interface Backdrop {
  file: string;
  width: number;
  height: number;
  header: number;
  boxes: Box[];
}

// Stored section rectangles identify the responsive layout without recording
// screen dimensions. Only bundled artwork can supply a file name.
export function backdropFor(clip: Clip,device?:Replay['device']): Backdrop {
  const layouts = art[clip.page] as Backdrop[];
  function distance(layout: Backdrop) {
    return clip.boxes.reduce((sum, [key,x,y,w,h]) => {
      const dest = layout.boxes.find(b => b[0] === key);
      return dest ? sum + Math.abs(x-dest[1]) + Math.abs(w-dest[3]) +
        Math.abs(y-dest[2]) + Math.abs(h-dest[4]) : sum;
    },device && clip.page in product && (
      device==="Desktop" ? layout.width<1024 : device==="Mobile" ? layout.width>=768 :
      layout.width<768 || layout.width>=1024
    ) ? 100 : 0);
  }
  return layouts.reduce((best,item) => distance(item) < distance(best) ? item : best);
}

const bound = (v:number) => Math.max(0, Math.min(100,v));

// Reproject within the matching section, including when a heatmap combines
// stacked and side-by-side product grids. Units here are document thousandths.
export function project(clip:Clip, layout:Backdrop, frame:Frame) {
  const x = frame[2]*10;
  const origin = frame[4]*(1000-clip.view)/1000;
  const y = origin + frame[3]*clip.view/100;
  const header = layout.header/layout.height*1000;
  if (header && y-origin < header) return {x:x/10, y:(y-origin)/10};
  const box = clip.boxes.find(([,l,t,w,h]) => x>=l && x<=l+w && y>=t && y<=t+h);
  const target = box && layout.boxes.find(b=>b[0]===box[0]);
  if (!box || !target) return {x:x/10,y:y/10};
  return {
    x:bound((target[1]+(x-box[1])/box[3]*target[3])/10),
    y:bound((target[2]+(y-box[2])/box[4]*target[4])/10),
  };
}

export function timeline(clip:Clip, layout:Backdrop) {
  let pointer: {x:number;y:number} | null = null;
  return clip.frames.map(frame=>{
    const scroll = frame[4]/1000*(1000-clip.view);
    if (frame[1]!=="scroll") {
      const point = project(clip,layout,frame);
      pointer = {x:point.x,y:frame[3]*clip.view/100 < layout.header/layout.height*1000
        ? frame[3] : bound((point.y*10-scroll)*100/clip.view)};
    }
    return {frame,scroll,pointer};
  });
}

// Keep the pointer stationary during scroll-only samples and long idle gaps.
// Interpolate only the last 200 ms before the next recorded position.
export function positionAt(track:ReturnType<typeof timeline>, tick:number) {
  let index = track.length-1;
  while (index > 0 && track[index].frame[0] > tick) index--;
  const current = track[index];
  const next = track[index+1];
  if (!next) return current;
  const fraction = Math.max(0,1-(next.frame[0]-tick)/Math.min(2,next.frame[0]-current.frame[0]));
  const mix = (a:number,b:number) => a + (b-a)*fraction;
  return {
    frame:current.frame,
    scroll:mix(current.scroll,next.scroll),
    pointer:current.pointer && next.pointer ? {
      x:mix(current.pointer.x,next.pointer.x),y:mix(current.pointer.y,next.pointer.y),
    } : current.pointer,
  };
}

// Use the page position for the spot name. The same product link can appear
// in the catalog, updates or footer. Never derive labels from visitor text.
export function spotLabel(layout:Backdrop,x:number,y:number) {
  if (y*layout.height/100 < layout.header) return "Navigation";
  const box = layout.boxes.find(([,l,t,w,h])=>x*10>=l && x*10<=l+w && y*10>=t && y*10<=t+h);
  return box ? zones[box[0]] : "Between sections";
}

export function heatSpots(rows:Replay[],layout:Backdrop) {
  type Spot = {x:number;y:number;total:number;label:string};
  const cells = new Map<string,Spot[]>();
  const aspect = layout.height/layout.width;
  const radius = 3;
  // Search adjacent cells so near-identical clicks across a grid boundary
  // count together. Distances on both axes are percentages of page width.
  for (const {clip} of rows) {
    for (const frame of clip.frames) {
      if (frame[1] !== "click") continue;
      const {x,y} = project(clip,layout,frame);
      // Product pages can place several actions inside one large section.
      // Prefer their validated action ID. Keep studio spots grouped by section.
      const action = frame[5];
      const label = action && Object.hasOwn(product,clip.page) ? zones[action] : spotLabel(layout,x,y);
      const col = Math.floor(x/radius);
      const line = Math.floor(y*aspect/radius);
      let nearest = radius;
      let bin:Spot|undefined;
      for (let i=col-1;i<=col+1;i++) {
        for (let j=line-1;j<=line+1;j++) {
          for (const other of cells.get(i+":"+j)??[]) {
            const distance = Math.hypot(x-other.x,(y-other.y)*aspect);
            if (other.label===label && distance<nearest) { bin=other; nearest=distance; }
          }
        }
      }
      bin ??= {x,y,total:0,label};
      const oldKey = Math.floor(bin.x/radius)+":"+Math.floor(bin.y*aspect/radius);
      bin.total++;
      bin.x += (x-bin.x)/bin.total;
      bin.y += (y-bin.y)/bin.total;
      const key = Math.floor(bin.x/radius)+":"+Math.floor(bin.y*aspect/radius);
      if (bin.total===1 || key!==oldKey) {
        if (key!==oldKey) cells.set(oldKey,cells.get(oldKey)!.filter(spot=>spot!==bin));
        const group=cells.get(key)??[];
        group.push(bin);
        cells.set(key,group);
      }
    }
  }
  return Array.from(cells.values()).flat().sort((a,b)=>b.total-a.total || a.y-b.y || a.x-b.x);
}

// Leave a brief pause after an action and two samples of lead-in before
// the next action. Seeking always uses the original uncompressed clock.
export function skipIdleTime(clip:Clip,tick:number) {
  let last=0;
  for (const [time] of clip.frames) {
    if (time>tick) break;
    last=time;
  }
  const next = clip.frames.find(f=>f[0]>tick)?.[0] ?? clip.duration;
  return next-last>30 && tick-last>=8 ? Math.max(tick,next-3) : tick;
}
