import art from "./replay-art.json";
import type { Box, Clip, Frame } from "./replays";

export interface Backdrop {
  file: string;
  width: number;
  height: number;
  header: number;
  boxes: Box[];
}

// Stored section rectangles identify the responsive layout without recording
// screen dimensions. Only bundled artwork can supply a file name.
export function backdropFor(clip: Clip): Backdrop {
  const layouts = art[clip.page] as Backdrop[];
  function distance(layout: Backdrop) {
    return clip.boxes.reduce((sum, [key,x,y,w,h]) => {
      const dest = layout.boxes.find(b => b[0] === key);
      return dest ? sum + Math.abs(x-dest[1]) + Math.abs(w-dest[3]) +
        Math.abs(y-dest[2]) + Math.abs(h-dest[4]) : sum;
    },0);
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
  if (y-origin < header) return {x:x/10, y:(y-origin)/10};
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
