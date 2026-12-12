import type { Vec3 } from "@/lib/iso";
import type { Tone } from "@/lib/status";
import { IsoBox, type IsoFill } from "./iso-box";

export interface IsoCrateProps {
  at?: Vec3;
  /** Edge length in world units. Default 0.36. */
  size?: number;
  tone?: Tone;
  /** Fill of the lit faces. `tint` for normal work, `cross` for scrap, `hatch` for in-progress. */
  fill?: IsoFill;
  depth?: number;
}

/** One unit of work: a ticket, a PR, a build artifact. */
export function IsoCrate({ at = [0, 0, 0], size = 0.36, tone = "signal", fill = "tint" }: IsoCrateProps) {
  return <IsoBox at={at} size={[size, size, size]} tone={tone} top={fill} left={fill} right="solid" />;
}
IsoCrate.isoFootprint = (p: IsoCrateProps): [number, number] => [p.size ?? 0.36, p.size ?? 0.36];

export interface IsoStackProps {
  at?: Vec3;
  /** How many crates are waiting. */
  count: number;
  /** Crates drawn before the stack is capped with a "+n" style top marker. Default 12. */
  max?: number;
  tone?: Tone;
  depth?: number;
}

/** A pile of waiting work on a pallet: queue depth you can see from across the room. */
export function IsoStack({ at = [0, 0, 0], count, max = 12, tone = "info" }: IsoStackProps) {
  const [x, y, z] = at;
  const s = 0.36, gap = 0.06;
  const shown = Math.min(count, max);
  const crates: React.ReactNode[] = [];
  for (let i = 0; i < shown; i++) {
    const layer = Math.floor(i / 4), slot = i % 4;
    const cx = slot % 2, cy = Math.floor(slot / 2);
    crates.push(
      <IsoCrate
        key={i}
        at={[x + 0.07 + cx * (s + gap), y + 0.07 + cy * (s + gap), z + 0.08 + layer * s]}
        tone={tone}
        fill={count > max && i >= shown - 4 ? "dense" : "tint"}
      />,
    );
  }
  return (
    <g>
      <IsoBox at={[x, y, z]} size={[0.92, 0.92, 0.08]} right="solid" left="dots" top="dots" />
      {crates}
    </g>
  );
}
IsoStack.isoFootprint = (): [number, number] => [0.92, 0.92];
