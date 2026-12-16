import { expect, test } from "vitest";
import { existsSync } from "node:fs";
import art from "../src/lib/replay-art.json";
import { backdropFor, positionAt, project, skipIdleTime, timeline, type Backdrop } from "../src/lib/replay-view";
import type { Clip } from "../src/lib/replays";

const desktop = art.home.find(a=>a.width===1440) as Backdrop;
const phone = art.home.find(a=>a.width===375) as Backdrop;
const clip: Clip = {
  page:"home", consent:"replay-v1", duration:120, view:200, boxes:desktop.boxes,
  frames:[[0,"scroll",0,0,0,null],[2,"move",20,50,0,null],[6,"scroll",0,0,100,null],
    [10,"click",30,85,100,"doxiedrop"],[90,"move",80,40,100,null]],
};

test("all public reference layouts resolve from section geometry alone",()=>{
  for (const page of ["home","work"] as const) {
    for (const image of art[page] as Backdrop[]) {
      expect(backdropFor({...clip,page,boxes:image.boxes})).toEqual(image);
      expect(image.file).toMatch(/^(home|work)-\d+-[a-f0-9]+\.webp$/);
      expect(existsSync("public/media/replay/"+image.file)).toBe(true);
    }
  }
});

test("motion interpolates between samples without drifting during scroll or idle time",()=>{
  const track = timeline(clip,desktop);
  expect(positionAt(track,0).pointer).toBeNull();
  expect(positionAt(track,5)).toMatchObject({pointer:{x:20,y:50},scroll:40});
  expect(positionAt(track,9).pointer?.x).toBeCloseTo(25);
  expect(positionAt(track,10).frame[1]).toBe("click");
  expect(positionAt(track,50).pointer).toEqual(positionAt(track,10).pointer);
  expect(positionAt(track,120).pointer?.x).toBeCloseTo(80);
});

test("heatmap aligns the same product across column counts and keeps sticky navigation at the top",()=>{
  const hit = project(clip,phone,clip.frames[3]);
  expect(hit.x).toBeCloseTo(50,0);
  expect(hit.y).toBeCloseTo(15,1);
  expect(project(clip,desktop,[100,"click",20,5,700,null])).toEqual({x:20,y:1});
});

test("idle skipping leaves clicks and the end of the session accessible",()=>{
  expect(skipIdleTime(clip,9)).toBe(9);
  expect(skipIdleTime(clip,10)).toBe(10);
  expect(skipIdleTime(clip,18)).toBe(87);
  expect(skipIdleTime(clip,89)).toBe(89);
  expect(skipIdleTime(clip,119)).toBe(119);
});
