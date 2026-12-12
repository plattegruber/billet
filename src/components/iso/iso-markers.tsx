import { add, project, type Vec3 } from "@/lib/iso";
import { STATUS_META, TONE_VAR, type Status, type Tone } from "@/lib/status";
import { StatusGlyph } from "@/components/ui/status-lamp";
import { IsoBox } from "./iso-box";
import { useIso } from "./iso-scene";

export interface IsoBeaconProps {
  /** World position of the base of the pole. */
  at: Vec3;
  status: Status;
  /** Pole height in world units. */
  height?: number;
  depth?: number;
}

/** A signal lamp on a pole. Pulses while running, blinks when failed, otherwise sits still. */
export function IsoBeacon({ at, status, height = 0.45 }: IsoBeaconProps) {
  const { unit, offset } = useIso();
  const meta = STATUS_META[status];
  const [bx, by] = project(add(offset, at), unit);
  const ty = by - height * unit;
  const color = TONE_VAR[meta.tone];
  return (
    <g>
      <line x1={bx} y1={by} x2={bx} y2={ty} stroke="var(--color-ink)" strokeWidth="1.25" />
      {meta.active && <circle cx={bx} cy={ty} r="4.5" fill="none" stroke={color} strokeWidth="1.5" className="iso-ring" />}
      <circle
        cx={bx}
        cy={ty}
        r="4.5"
        fill={status === "idle" ? "var(--color-surface)" : color}
        stroke="var(--color-ink)"
        strokeWidth="1.25"
        className={status === "failed" ? "animate-blink" : undefined}
      />
    </g>
  );
}

export interface IsoLabelProps {
  /** World point the label refers to. */
  at: Vec3;
  title: string;
  /** Second line in mono: a count, a rate, a duration. */
  detail?: string;
  /** Adds the status glyph and colour. */
  status?: Status;
  /** Leader line length in px. */
  rise?: number;
  /** Which side of the leader the flag sits on. */
  side?: "left" | "right";
}

/**
 * A callout. Labels are drawn flat, facing the reader, above everything else —
 * the drawing can be isometric but the words never are.
 */
export function IsoLabel({ at, title, detail, status, rise = 26, side = "right" }: IsoLabelProps) {
  const { unit, offset } = useIso();
  const [ax, ay] = project(add(offset, at), unit);
  const glyph = status ? 14 : 0;
  const w = Math.max(title.length * 6.9, (detail?.length ?? 0) * 6.1) + 14 + glyph;
  const h = detail ? 31 : 19;
  const bx = side === "right" ? ax : ax - w;
  const by = ay - rise - h;
  const tone: Tone = status ? STATUS_META[status].tone : "neutral";
  return (
    <g>
      <line x1={ax} y1={ay} x2={ax} y2={ay - rise} stroke="var(--color-ink)" strokeWidth="1" />
      <circle cx={ax} cy={ay} r="2" fill="var(--color-ink)" />
      <rect x={bx} y={by} width={w} height={h} fill="var(--color-surface)" stroke="var(--color-ink)" strokeWidth="1" />
      <rect x={side === "right" ? bx : bx + w - 3} y={by} width="3" height={h} fill={TONE_VAR[tone]} />
      {status && (
        <g transform={`translate(${bx + 9} ${by + 4.5}) scale(0.85)`} style={{ color: TONE_VAR[tone] }}>
          <StatusGlyph status={status} />
        </g>
      )}
      <text x={bx + 9 + glyph} y={by + 13} className="label fill-ink text-[11px]">{title}</text>
      {detail && <text x={bx + 9 + glyph} y={by + 25} className="num fill-ink-2 text-[10px]">{detail}</text>}
    </g>
  );
}
IsoLabel.isoLayer = 1;

export interface IsoPipeProps {
  /** World points the line passes through, in order of flow. */
  points: Vec3[];
  tone?: Tone;
  /** Animate dashes along the line in the direction of flow. */
  flow?: boolean;
  /** Dashed even when not flowing (a planned or inactive route). */
  dashed?: boolean;
}

/** A line on the ground between things: a rework loop, a data feed, a dependency. Ends in an arrowhead. */
export function IsoPipe({ points, tone = "neutral", flow, dashed }: IsoPipeProps) {
  const { unit, offset } = useIso();
  const pts = points.map((p) => project(add(offset, p), unit));
  const d = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join("");
  const [ex, ey] = pts[pts.length - 1];
  const [px, py] = pts[pts.length - 2] ?? pts[0];
  const ang = (Math.atan2(ey - py, ex - px) * 180) / Math.PI;
  const color = TONE_VAR[tone];
  return (
    <g>
      <path
        d={d}
        fill="none"
        stroke={color}
        strokeWidth="1.5"
        strokeDasharray={flow || dashed ? "5 3" : undefined}
        style={flow ? { animation: "iso-flow 0.8s linear infinite" } : undefined}
      />
      <path d="M0 0-7-3.5V3.5Z" fill={color} transform={`translate(${ex} ${ey}) rotate(${ang})`} />
    </g>
  );
}
IsoPipe.isoLayer = -1;

export interface IsoAgentProps {
  at?: Vec3;
  status?: Status;
  depth?: number;
}

/** A worker on the floor: a small hovering unit. It bobs while it is working and sits down when it is not. */
export function IsoAgent({ at = [0, 0, 0], status = "running" }: IsoAgentProps) {
  const { unit, offset } = useIso();
  const meta = STATUS_META[status];
  const [x, y, z] = at;
  const s = 0.38;
  const [gx, gy] = project(add(offset, [x + s / 2, y + s / 2, z]), unit);
  const [tx, ty] = project(add(offset, [x + s / 2, y + s / 2, z + (meta.active ? 0.2 : 0) + s]), unit);
  const eye = unit * s;
  return (
    <g>
      <ellipse cx={gx} cy={gy} rx={unit * 0.26} ry={unit * 0.13} fill="var(--color-ink)" opacity="0.16" />
      <g style={meta.active ? { animation: "iso-hover 1.6s ease-in-out infinite" } : undefined}>
        <IsoBox
          at={[x, y, z + (meta.active ? 0.2 : 0)]}
          size={[s, s, s]}
          tone={meta.tone}
          top={status === "idle" ? "paper" : "solid"}
          right="dense"
          decals={{
            left: (
              <g fill="var(--color-ink)">
                <rect x={eye * 0.2} y={eye * 0.3} width={eye * 0.18} height={eye * 0.22} />
                <rect x={eye * 0.6} y={eye * 0.3} width={eye * 0.18} height={eye * 0.22} />
              </g>
            ),
          }}
        />
        <line x1={tx} y1={ty} x2={tx} y2={ty - 6} stroke="var(--color-ink)" strokeWidth="1.25" />
        <circle cx={tx} cy={ty - 7} r="1.8" fill={TONE_VAR[meta.tone]} stroke="var(--color-ink)" strokeWidth="1" />
      </g>
    </g>
  );
}
IsoAgent.isoFootprint = (): [number, number] => [0.38, 0.38];
