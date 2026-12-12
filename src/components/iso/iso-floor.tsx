import type { Vec3 } from "@/lib/iso";
import { IsoBox } from "./iso-box";
import { useIso } from "./iso-scene";

export interface IsoFloorProps {
  at?: Vec3;
  /** [width along x, depth along y] in world units. */
  size: [number, number];
  /** Surface marking. `grid` = one line per world unit, `dots` = one dot per unit. */
  grid?: "grid" | "dots" | "none";
  /** Slab thickness in world units. */
  thickness?: number;
  /** Text painted along the near-left edge, e.g. a line or bay name. */
  title?: string;
}

/** The ground slab. Always drawn first. The grid is the same one you position parts on. */
export function IsoFloor({ at = [0, 0, 0], size, grid = "grid", thickness = 0.18, title }: IsoFloorProps) {
  const { unit } = useIso();
  const [w, d] = size;
  const marks: React.ReactNode[] = [];
  if (grid === "grid") {
    for (let i = 1; i < w; i++) marks.push(<line key={`x${i}`} x1={i * unit} x2={i * unit} y1={0} y2={d * unit} />);
    for (let j = 1; j < d; j++) marks.push(<line key={`y${j}`} y1={j * unit} y2={j * unit} x1={0} x2={w * unit} />);
  } else if (grid === "dots") {
    for (let i = 1; i < w; i++) for (let j = 1; j < d; j++) marks.push(<circle key={`${i}-${j}`} cx={i * unit} cy={j * unit} r="1" fill="var(--color-ink-3)" stroke="none" />);
  }
  return (
    <IsoBox
      at={[at[0], at[1], at[2] - thickness]}
      size={[w, d, thickness]}
      left="dense"
      right="cross"
      decals={{
        top: (
          <g stroke="var(--color-line)" strokeWidth="1">
            {marks}
            {title && (
              <text x={10} y={d * unit - 10} stroke="none" className="label fill-ink-3 text-[11px]">{title}</text>
            )}
          </g>
        ),
      }}
    />
  );
}
IsoFloor.isoLayer = -2;
