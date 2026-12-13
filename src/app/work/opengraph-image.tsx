import { renderOgCard, ogSize, ogContentType } from "@/lib/og-card";

export const dynamic = "force-static";
export const size = ogSize;
export const contentType = ogContentType;
export const alt =
  "Doyel Labs — SteadFast Transportation case study.";

export default function Image() {
  return renderOgCard({
    eyebrow: "WORK · DOYEL LABS",
    segments: [{ text: "SteadFast" }, { text: "Transportation", accent: true }],
  });
}
