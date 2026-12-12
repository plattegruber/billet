import { add, planeMatrix, project, type IsoPlaneName, type Vec3 } from "@/lib/iso";
import { TONE_VAR, type Tone } from "@/lib/status";
import { useIso } from "./iso-scene";

/**
 * How a face is filled.
 * paper = blank · tint = light wash of the tone · solid = full tone ·
 * hatch / dense = shading or "in progress" · cross = scrap · dots = waiting.
 */
export type IsoFill = "paper" | "tint" | "solid" | "hatch" | "dense" | "cross" | "dots";

export interface IsoPlaneProps {
  plane: IsoPlaneName;
  /**
   * World position of the plane's local origin.
   * top: the far corner (min x, min y). left: the top-left corner of a face looking toward +y.
   * right: the top-near corner of a face looking toward +x.
   */
  at: Vec3;
  /** Size in world units: [along, across] for top, [along, down] for left/right. */
  size: [number, number];
  fill?: IsoFill;
  tone?: Tone;
  /** Draw the outline. Default true. */
  outline?: boolean;
  /** Drawn in the plane's flat pixel space: 0,0 is the origin, x runs along the face, y runs across/down. */
  children?: React.ReactNode;
}

/** A single flat face in the scene. Anything you draw inside it lies on that face. */
export function IsoPlane({ plane, at, size, fill = "paper", tone = "neutral", outline = true, children }: IsoPlaneProps) {
  const { unit, pid, offset } = useIso();
  const w = size[0] * unit, h = size[1] * unit;
  const color = TONE_VAR[tone];
  return (
    <g transform={planeMatrix(plane, project(add(offset, at), unit))}>
      <rect width={w} height={h} fill={fill === "solid" ? color : "var(--color-surface)"} />
      {fill === "tint" && <rect width={w} height={h} fill={color} opacity="0.18" />}
      {fill !== "paper" && fill !== "solid" && fill !== "tint" && <rect width={w} height={h} fill={`url(#${pid}-${fill}-${tone})`} />}
      {children}
      {outline && <rect width={w} height={h} fill="none" stroke="var(--color-ink)" strokeWidth="1.25" />}
    </g>
  );
}

export interface IsoBoxProps {
  /** World position of the far-bottom corner (min x, min y, min z). */
  at?: Vec3;
  /** [width along x, depth along y, height along z] in world units. */
  size: Vec3;
  /** Colour role for tinted, solid and textured faces. */
  tone?: Tone;
  /** Face fills. Defaults: light comes from the top-left, so the right face is hatched. */
  top?: IsoFill;
  left?: IsoFill;
  right?: IsoFill;
  /** Extra drawing on a face, in that face's flat pixel space (see IsoPlane). */
  decals?: { top?: React.ReactNode; left?: React.ReactNode; right?: React.ReactNode };
  /** Explicit sort key; overrides the one derived from `at` and `size`. */
  depth?: number;
}

/** The basic solid. Everything else in the kit is made of these. */
export function IsoBox({ at = [0, 0, 0], size, tone = "neutral", top = "paper", left = "paper", right = "hatch", decals }: IsoBoxProps) {
  const [x, y, z] = at;
  const [w, d, h] = size;
  return (
    <g>
      {h > 0 && (
        <>
          <IsoPlane plane="left" at={[x, y + d, z + h]} size={[w, h]} fill={left} tone={tone}>{decals?.left}</IsoPlane>
          <IsoPlane plane="right" at={[x + w, y + d, z + h]} size={[d, h]} fill={right} tone={tone}>{decals?.right}</IsoPlane>
        </>
      )}
      <IsoPlane plane="top" at={[x, y, z + h]} size={[w, d]} fill={top} tone={tone}>{decals?.top}</IsoPlane>
    </g>
  );
}
