import { cn } from "../cn";
import { TONE_TEXT, type Tone } from "../status";

export type TextureKind = "hatch" | "hatch-dense" | "cross" | "dots" | "grid";
const TEXTURE_CLASS: Record<TextureKind, string> = {
  hatch: "tx-hatch",
  "hatch-dense": "tx-hatch-dense",
  cross: "tx-cross",
  dots: "tx-dots",
  grid: "tx-grid",
};
/** Classes for a textured fill (legend swatch, empty state). hatch = in progress · cross = scrap · dots = waiting. */
export function textureClass(kind: TextureKind, tone: Tone = "neutral", className?: string) {
  return cn(TEXTURE_CLASS[kind], TONE_TEXT[tone], className);
}
