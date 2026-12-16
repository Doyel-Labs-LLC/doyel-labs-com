// Stable protocol IDs. Only the fixed labels below may appear in the player.
export const pages = { home: "Home", work: "Work" };
export const zones = {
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
export type ReplayPage = keyof typeof pages;
export type Zone = keyof typeof zones;
// Layout in thousandths of the document. Frame time in tenths of a second,
// pointer in viewport percentages, scroll in thousandths of available travel.
export type Box = [Zone, number, number, number, number];
export type Frame = [number, "scroll" | "move" | "click", number, number, number, typeof productKeys[number] | null];
export interface Clip {
  consent: "replay-v1";
  page: ReplayPage;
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
  if (!object(value, ["consent","page","view","duration","boxes","frames"]) ||
      value.consent !== "replay-v1" || (value.page !== "home" && value.page !== "work") ||
      !int(value.view, 1000, 1) || !int(value.duration, maxTicks, 1) ||
      !Array.isArray(value.boxes) || !value.boxes.length || value.boxes.length > Object.keys(zones).length ||
      !Array.isArray(value.frames) || value.frames.length < 2 || value.frames.length > maxFrames) return false;
  const seen = new Set<string>();
  for (const box of value.boxes) {
    if (!Array.isArray(box) || box.length !== 5) return false;
    const [id,x,y,w,h] = box;
    if (typeof id !== "string" || !Object.hasOwn(zones,id) || seen.has(id) ||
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
        (key !== null && (kind !== "click" || !productKeys.includes(key)))) return false;
    previous = time;
  }
  return value.frames[0][0] === 0 && value.frames[0][1] === "scroll";
}

export function isReplay(value: unknown): value is Replay {
  return object(value, ["hour","country","region","device","os","clip"]) &&
    int(value.hour, 999999, 1) && typeof value.country === "string" && /^(?:[A-Z]{2}|\?)$/.test(value.country) &&
    typeof value.region === "string" && /^[\p{L}\p{M} .’'?-]{1,80}$/u.test(value.region) &&
    devices.some(d => d === value.device) && systems.some(os => os === value.os) && isClip(value.clip);
}

export function isReplayReport(value: unknown): value is ReplayReport {
  return object(value, ["enabled","limited","rows"]) && typeof value.enabled === "boolean" &&
    typeof value.limited === "boolean" && Array.isArray(value.rows) && value.rows.length <= replayLimit &&
    value.rows.every(isReplay);
}
