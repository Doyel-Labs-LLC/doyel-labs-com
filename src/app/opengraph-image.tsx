import { renderOgCard, ogSize, ogContentType } from "@/lib/og-card";
import { studioTitle } from "@/lib/site";

export const dynamic = "force-static";
export const size = ogSize;
export const contentType = ogContentType;
export const alt = studioTitle;

export default function Image() {
  return renderOgCard({
    eyebrow: "DOYEL LABS  ·  CASPER, WYOMING",
    segments: [{ text: "Software for" }, { text: "work & play.", accent: true }],
  });
}
