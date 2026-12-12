import type { Vec3 } from "@/lib/iso";
import { STATUS_META, TONE_VAR, type Status } from "@/lib/status";
import { IsoBox } from "./iso-box";
import { IsoBeacon } from "./iso-markers";
import { useIso } from "./iso-scene";

export interface IsoStationProps {
  at?: Vec3;
  /** [width, depth, height]. Default [2, 2, 1.3]. */
  size?: Vec3;
  /**
   * machine = general processing (build, test, review).
   * press = a forming step with a moving head (compile, package, deploy).
   * dock = a low pad where work enters or leaves (intake, release).
   */
  variant?: "machine" | "press" | "dock";
  status?: Status;
  /** 0–1 utilisation, drawn as a gauge on the right face. */
  load?: number;
  /** Short reference painted on the left face, e.g. "B-02". */
  code?: string;
  depth?: number;
}

const DEFAULT_SIZE: Vec3 = [2, 2, 1.3];

/**
 * A place where work is done. State is encoded three ways at once — colour wash, beacon and motion —
 * and only a running station moves.
 */
export function IsoStation({ at = [0, 0, 0], size = DEFAULT_SIZE, variant = "machine", status = "idle", load, code }: IsoStationProps) {
  const { unit } = useIso();
  const [x, y, z] = at;
  const [w, d, h] = size;
  const meta = STATUS_META[status];
  const tone = meta.tone;
  const wash = status === "idle" ? "paper" : "tint";
  const color = TONE_VAR[tone];

  const codeDecal = code && (
    <text x={8} y={16} className="num fill-ink text-[11px] font-medium">{code}</text>
  );

  if (variant === "dock") {
    const cx = (w * unit) / 2, cy = (d * unit) / 2;
    return (
      <g>
        <IsoBox
          at={at}
          size={[w, d, 0.22]}
          tone={tone}
          top={status === "idle" ? "dots" : "tint"}
          right="solid"
          left="hatch"
          decals={{
            top: (
              <g fill="none" stroke={status === "idle" ? "var(--color-ink-3)" : color} strokeWidth="2">
                {[-10, 0, 10].map((o) => <path key={o} d={`M${cx + o - 5} ${cy - 9}l8 9-8 9`} />)}
              </g>
            ),
          }}
        />
        <IsoBeacon at={[x + w - 0.15, y + 0.15, z + 0.22]} status={status} />
      </g>
    );
  }

  if (variant === "press") {
    const baseH = h * 0.3, headH = h * 0.26;
    const stroke = h * 0.3;
    return (
      <g>
        <IsoBox at={at} size={[w, d, baseH]} tone={tone} left={wash} right="hatch" top="dots" decals={{ left: codeDecal }} />
        <IsoBox at={[x + 0.1, y + d / 2 - 0.1, z + baseH]} size={[0.2, 0.2, h - baseH]} right="dense" />
        <g style={meta.active ? ({ animation: "iso-press 1.4s cubic-bezier(.7,0,.3,1) infinite", "--iso-stroke": `${stroke * unit}px` } as React.CSSProperties) : undefined}>
          <IsoBox at={[x + 0.4, y + 0.35, z + h - headH - 0.1]} size={[w - 0.8, d - 0.7, headH]} tone={tone} top={status === "idle" ? "paper" : "solid"} left={wash} right="dense" />
        </g>
        <IsoBox at={[x + w - 0.3, y + d / 2 - 0.1, z + baseH]} size={[0.2, 0.2, h - baseH]} right="dense" />
        <IsoBox at={[x, y + d / 2 - 0.18, z + h]} size={[w, 0.36, 0.16]} right="solid" />
        <IsoBeacon at={[x + w - 0.2, y + d / 2, z + h + 0.16]} status={status} />
      </g>
    );
  }

  const baseH = h * 0.62, capH = h - baseH, inset = 0.3;
  const faceD = d * unit;
  const v = Math.min(1, Math.max(0, load ?? 0));
  return (
    <g>
      <IsoBox
        at={at}
        size={[w, d, baseH]}
        tone={tone}
        left={wash}
        right="hatch"
        decals={{
          left: (
            <>
              {codeDecal}
              <g stroke="var(--color-ink)" strokeWidth="1.25">
                {[0, 1, 2].map((i) => <line key={i} x1={w * unit - 26} x2={w * unit - 8} y1={baseH * unit - 8 - i * 5} y2={baseH * unit - 8 - i * 5} />)}
              </g>
            </>
          ),
          right: load !== undefined && (
            <g>
              <rect x={7} y={7} width={faceD - 14} height={7} fill="var(--color-surface)" stroke="var(--color-ink)" strokeWidth="1" />
              <rect x={7} y={7} width={(faceD - 14) * v} height={7} fill={v >= 0.9 ? "var(--color-signal)" : "var(--color-ink)"} style={{ transition: "width 500ms var(--ease-snap)" }} />
            </g>
          ),
        }}
      />
      <IsoBox
        at={[x + inset, y + inset, z + baseH]}
        size={[w - inset * 2, d - inset * 2, capH]}
        tone={tone}
        top={status === "running" ? "hatch" : status === "failed" ? "cross" : status === "idle" ? "paper" : "tint"}
        left="paper"
        right="dense"
      />
      <IsoBeacon at={[x + w - 0.15, y + 0.15, z + baseH]} status={status} />
    </g>
  );
}
IsoStation.isoFootprint = (p: IsoStationProps): [number, number] => [(p.size ?? DEFAULT_SIZE)[0], (p.size ?? DEFAULT_SIZE)[1]];
