import { cn } from "@/lib/cn";
import { TONE_TEXT, type Tone } from "@/lib/status";

export type TextureKind = "hatch" | "hatch-dense" | "cross" | "dots" | "grid";

const TEXTURE_CLASS: Record<TextureKind, string> = {
  hatch: "tx-hatch",
  "hatch-dense": "tx-hatch-dense",
  cross: "tx-cross",
  dots: "tx-dots",
  grid: "tx-grid",
};

export interface TextureProps extends React.HTMLAttributes<HTMLDivElement> {
  kind: TextureKind;
  tone?: Tone;
}

/**
 * A textured fill. Use it as a legend swatch, an empty-state backdrop or a placeholder block.
 * hatch = in progress · cross = scrap · dots = waiting/capacity.
 */
export function Texture({ kind, tone = "neutral", className, ...props }: TextureProps) {
  return <div aria-hidden {...props} className={cn(TEXTURE_CLASS[kind], TONE_TEXT[tone], className)} />;
}
