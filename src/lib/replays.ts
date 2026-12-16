// Stable protocol IDs. Only the fixed labels below may appear in the player.
export const pages = {
  home:"Home", work:"Work", wage:"RouteWage", pricing:"RouteWage · Pricing",
  how:"RouteWage · How it works", compliance:"RouteWage · Compliance",
  about:"RouteWage · About", loop:"ConnectionLoop", desk:"BAI Desk",
};
export const destinations = {
  routewage:{origin:"https://routewage.com",pages:["wage","pricing","how","compliance","about"],goal:"access"},
  connectionloop:{origin:"https://connectionloop.app",pages:["loop"],goal:"getApp"},
  bai:{origin:"https://baidesk.app",pages:["desk"],goal:"access"},
} as const;
export type Destination = keyof typeof destinations;
export const isDestination = (value:unknown):value is Destination =>
  typeof value==="string" && Object.hasOwn(destinations,value);
export const zones = {
  access:"Request access", getApp:"Get the app", price:"Pricing", content:"Page content",
  hero: "Introduction", updates: "Product updates", story: "Our story", services: "Services",
  steadfast: "SteadFast", payroll: "Payroll workspace", footer: "Footer",
  doxiedrop: "Doxie Drop", routewage: "RouteWage", connectionloop: "ConnectionLoop", bai: "BAI Desk",
};
export const productKeys = ["doxiedrop", "routewage", "connectionloop", "bai"] as const;
export const systems = ["iOS", "Android", "Windows", "macOS", "ChromeOS", "Linux", "Other"] as const;
export const devices = ["Mobile", "Tablet", "Desktop"] as const;
export const replayLimit = 40;
export const maxFrames = 360;
export const maxTicks = 3000;
export const lifetime = 14 * 86400;
export type ReplayPage = "home"|"work";
export type ProductPage = Exclude<keyof typeof pages,ReplayPage>;
export type Zone = keyof typeof zones;
// Layout in thousandths of the document. Frame time in tenths of a second,
// pointer in viewport percentages, scroll in thousandths of available travel.
export type Box = [Zone, number, number, number, number];
export type Frame = [number, "scroll" | "move" | "click", number, number, number, typeof productKeys[number] | "access" | "getApp" | "price" | null];
export interface Clip {
  consent: "replay-v1";
  page: keyof typeof pages;
  view: number;
  duration: number;
  boxes: Box[];
  frames: Frame[];
}
export interface Replay {
  hour: number;
  country: string;
  region: string;
  device: typeof devices[number];
  os: typeof systems[number];
  clip: Clip;
  steps?: Clip[];
}
export interface ReplayReport {
  enabled: boolean;
  limited: boolean;
  rows: Replay[];
}

const int = (n: unknown, max: number, min = 0): n is number =>
  typeof n === "number" && Number.isInteger(n) && n >= min && n <= max;
const object = (value: unknown, keys: string[]): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value) &&
  Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));

export function isClip(value: unknown): value is Clip {
  return checkClip(value);
}

function checkClip(value:unknown, site?: Destination):value is Clip {
  if (!object(value, ["consent","page","view","duration","boxes","frames"]) ||
      value.consent !== "replay-v1" || (site ? !destinations[site].pages.some(p=>p===value.page) : (value.page !== "home" && value.page !== "work")) ||
      !int(value.view, 1000, 1) || !int(value.duration, maxTicks, 1) ||
      !Array.isArray(value.boxes) || !value.boxes.length || value.boxes.length > Object.keys(zones).length ||
      !Array.isArray(value.frames) || value.frames.length < 2 || value.frames.length > maxFrames) return false;
  const seen = new Set<string>();
  for (const box of value.boxes) {
    if (!Array.isArray(box) || box.length !== 5) return false;
    const [id,x,y,w,h] = box;
    if (typeof id !== "string" || !Object.hasOwn(zones,id) || seen.has(id) ||
        (site ? !["hero","footer","content"].includes(id) : ["access","getApp","price","content"].includes(id)) ||
        !int(x,999) || !int(y,999) || !int(w,1000-x,1) || !int(h,1000-y,1)) return false;
    seen.add(id);
  }
  let previous = 0;
  for (const frame of value.frames) {
    if (!Array.isArray(frame) || frame.length !== 6) return false;
    const [time,kind,x,y,scroll,key] = frame;
    if (!int(time,value.duration,previous) || !["scroll","move","click"].includes(kind) ||
        !int(x,100) || !int(y,100) || !int(scroll,1000) ||
        (kind === "scroll" && (x || y)) ||
        (key !== null && (kind !== "click" || (site ? !(key===destinations[site].goal || (site==="routewage" && key==="price")) : !productKeys.includes(key))))) return false;
    previous = time;
  }
  return value.frames[0][0] === 0 && value.frames[0][1] === "scroll";
}

export function isSteps(value:unknown,site:Destination):value is Clip[] {
  return Array.isArray(value) && value.length>=1 && value.length<=(site==="routewage"?8:1) &&
    value.every(clip=>checkClip(clip,site)) && value[0].page===destinations[site].pages[0] &&
    value.reduce((n,c)=>n+c.duration,0)<=maxTicks && value.reduce((n,c)=>n+c.frames.length,0)<=maxFrames;
}

export function isReplay(value: unknown): value is Replay {
  const keys=["hour","country","region","device","os","clip"];
  const linked=!!value && typeof value==="object" && Object.hasOwn(value,"steps");
  return object(value, linked?[...keys,"steps"]:keys) &&
    int(value.hour, 999999, 1) && typeof value.country === "string" && /^(?:[A-Z]{2}|\?)$/.test(value.country) &&
    typeof value.region === "string" && /^[\p{L}\p{M} .’'?-]{1,80}$/u.test(value.region) &&
    devices.some(d => d === value.device) && systems.some(os => os === value.os) && isClip(value.clip) &&
    (!linked || validPair(value.clip,value.steps));
}

function validPair(clip:Clip,steps:unknown) {
  const site=clip.frames.at(-1)?.[5];
  return isDestination(site) && isSteps(steps,site);
}

export function isReplayReport(value: unknown): value is ReplayReport {
  return object(value, ["enabled","limited","rows"]) && typeof value.enabled === "boolean" &&
    typeof value.limited === "boolean" && Array.isArray(value.rows) && value.rows.length <= replayLimit &&
    value.rows.every(isReplay);
}
