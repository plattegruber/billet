import { useId } from "react";
import { add, project, type Vec3 } from "@/lib/iso";
import type { Tone } from "@/lib/status";
import { IsoBox, type IsoFill } from "./iso-box";
import { IsoCrate } from "./iso-crate";
import { useIso } from "./iso-scene";

export interface IsoConveyorProps {
  /** World position of the belt's far-bottom corner, where items enter. */
  at?: Vec3;
  /** Direction of travel. */
  axis?: "x" | "y";
  /** Belt length in world units. */
  length: number;
  width?: number;
  height?: number;
  /** Travel toward the origin instead of away from it (−x or −y). */
  reverse?: boolean;
  /** Is work moving? A stopped belt keeps its crates but freezes them. */
  running?: boolean;
  /** Crates on the belt (work in transit). */
  items?: number;
  /** Seconds for a crate to travel the belt. Lower = higher throughput. */
  period?: number;
  /** Crate colour role and fill. */
  tone?: Tone;
  crateFill?: IsoFill;
  depth?: number;
}

/**
 * A belt between two stations. Motion means flow: crates and rollers move only while `running`,
 * and `period` sets how fast.
 */
export function IsoConveyor({ at = [0, 0, 0], axis = "x", length, reverse, width = 0.7, height = 0.4, running = true, items = 3, period = 4, tone = "signal", crateFill = "tint" }: IsoConveyorProps) {
  const { unit, offset } = useIso();
  const clip = useId();
  const [x, y, z] = at;
  const alongX = axis === "x";
  const size: Vec3 = alongX ? [length, width, height] : [width, length, height];
  const crate = 0.36;
  const travel = length - crate - 0.1;
  const step = unit * 0.3;
  const W = size[0] * unit, D = size[1] * unit;

  const start: Vec3 = alongX ? [x + 0.05, y + (width - crate) / 2, z + height] : [x + (width - crate) / 2, y + 0.05, z + height];
  const end: Vec3 = alongX ? [start[0] + travel, start[1], start[2]] : [start[0], start[1] + travel, start[2]];
  const from = reverse ? end : start;
  const a = project(add(offset, from), unit);
  const b = project(add(offset, reverse ? start : end), unit);
  const dir = reverse ? -1 : 1;
  const play = running ? "running" : "paused";

  const rollers: React.ReactNode[] = [];
  for (let p = -step; p < length * unit + step; p += step) {
    rollers.push(alongX ? <line key={p} x1={p} x2={p} y1={3} y2={D - 3} /> : <line key={p} y1={p} y2={p} x1={3} x2={W - 3} />);
  }

  return (
    <g>
      <IsoBox
        at={at}
        size={size}
        left={alongX ? "dots" : "paper"}
        right={alongX ? "hatch" : "dots"}
        decals={{
          top: (
            <>
              <clipPath id={clip}><rect width={W} height={D} /></clipPath>
              <g clipPath={`url(#${clip})`} stroke="var(--color-ink-3)" strokeWidth="1">
                <g
                  style={{
                    "--iso-dx": alongX ? `${step * dir}px` : "0px",
                    "--iso-dy": alongX ? "0px" : `${step * dir}px`,
                    animation: `iso-travel ${(period * step) / (travel * unit)}s linear infinite`,
                    animationPlayState: play,
                  } as React.CSSProperties}
                >
                  {rollers}
                </g>
              </g>
            </>
          ),
        }}
      />
      {Array.from({ length: items }, (_, i) => (
        <g
          key={i}
          style={{
            "--iso-dx": `${(b[0] - a[0]).toFixed(1)}px`,
            "--iso-dy": `${(b[1] - a[1]).toFixed(1)}px`,
            animation: `iso-travel ${period}s linear infinite`,
            animationDelay: `${(-(i + 0.5) / items) * period}s`,
            animationPlayState: play,
          } as React.CSSProperties}
        >
          <IsoCrate at={from} tone={tone} fill={crateFill} />
        </g>
      ))}
    </g>
  );
}
IsoConveyor.isoFootprint = (p: IsoConveyorProps): [number, number] =>
  (p.axis ?? "x") === "x" ? [p.length, p.width ?? 0.7] : [p.width ?? 0.7, p.length];
