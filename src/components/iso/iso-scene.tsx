import { Children, createContext, isValidElement, useContext, useId, useMemo } from "react";
import { cn } from "@/lib/cn";
import { ISO_COS, ISO_SIN, add, type Vec3 } from "@/lib/iso";
import { TONE_VAR, type Tone } from "@/lib/status";

interface IsoContextValue {
  unit: number;
  /** Prefix for the scene's texture pattern ids. */
  pid: string;
  /** World offset contributed by parent groups. */
  offset: Vec3;
}

const IsoContext = createContext<IsoContextValue | null>(null);

/** Read the scene's unit size, pattern prefix and current group offset. For building your own iso parts. */
export function useIso() {
  const ctx = useContext(IsoContext);
  if (!ctx) throw new Error("Iso components must be rendered inside <IsoScene>.");
  return ctx;
}

/** Statics an iso component can declare so the scene can depth-sort it. */
export interface IsoSortable {
  /** -1 = ground (floors, pipes), 0 = objects (default), 1 = overlay (labels). */
  isoLayer?: number;
  /** Ground footprint [w, d] for the given props. Defaults to `props.size`. */
  isoFootprint?: (props: never) => [number, number];
}

/**
 * Painter's algorithm: things further from the viewer (smaller x + y) are drawn first.
 * Reads `at`, `size` and optional `depth` from each direct child.
 */
function sortIso(children: React.ReactNode) {
  return Children.toArray(children)
    .filter(isValidElement)
    .map((el, i) => {
      const p = el.props as { at?: Vec3; size?: number[]; depth?: number };
      const type = el.type as IsoSortable;
      const at = p.at ?? [0, 0, 0];
      const foot = type.isoFootprint?.(p as never) ?? [p.size?.[0] ?? 0, p.size?.[1] ?? 0];
      const depth = p.depth ?? at[0] + foot[0] / 2 + at[1] + foot[1] / 2 + at[2] * 0.01;
      return { el, layer: type.isoLayer ?? 0, depth, i };
    })
    .sort((a, b) => a.layer - b.layer || a.depth - b.depth || a.i - b.i)
    .map((s) => s.el);
}

const TONES: Tone[] = ["neutral", "signal", "info", "ok", "warn", "fail"];

function ScenePatterns({ pid }: { pid: string }) {
  return (
    <defs>
      {TONES.map((tone) => {
        const color = tone === "neutral" ? "var(--color-ink-2)" : TONE_VAR[tone];
        const line = { stroke: color, strokeWidth: 1 };
        return (
          <g key={tone}>
            <pattern id={`${pid}-hatch-${tone}`} width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <line x1="0" y1="0" x2="0" y2="5" {...line} />
            </pattern>
            <pattern id={`${pid}-dense-${tone}`} width="3" height="3" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <line x1="0" y1="0" x2="0" y2="3" {...line} />
            </pattern>
            <pattern id={`${pid}-cross-${tone}`} width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <line x1="0" y1="0" x2="0" y2="5" {...line} />
              <line x1="0" y1="0" x2="5" y2="0" {...line} />
            </pattern>
            <pattern id={`${pid}-dots-${tone}`} width="6" height="6" patternUnits="userSpaceOnUse">
              <circle cx="3" cy="3" r="0.9" fill={color} />
            </pattern>
          </g>
        );
      })}
    </defs>
  );
}

export interface IsoSceneProps extends Omit<React.SVGAttributes<SVGSVGElement>, "viewBox"> {
  /** World bounds to frame: [width along x, depth along y, height along z]. */
  extent: Vec3;
  /** Pixels per world unit. Default 32. */
  unit?: number;
  /** Extra screen-space margin in px. */
  padding?: number;
  /** Accessible description of what the scene shows. Required: the drawing itself is not readable by assistive tech. */
  label: string;
}

/**
 * The canvas for isometric parts. Give it the world bounds to frame; it works out the viewBox,
 * supplies the textures, and depth-sorts its direct children so you can list parts in any order.
 */
export function IsoScene({ extent, unit = 32, padding = 16, label, className, children, ...props }: IsoSceneProps) {
  const pid = useId().replace(/:/g, "");
  const [w, d, h] = extent;
  const minX = -d * ISO_COS * unit - padding;
  const maxX = w * ISO_COS * unit + padding;
  const minY = -h * unit - padding;
  const maxY = (w + d) * ISO_SIN * unit + padding;
  const ctx = useMemo(() => ({ unit, pid, offset: [0, 0, 0] as Vec3 }), [unit, pid]);
  return (
    <svg
      {...props}
      role="img"
      aria-label={label}
      viewBox={`${minX} ${minY} ${maxX - minX} ${maxY - minY}`}
      width={maxX - minX}
      className={cn("block h-auto max-w-full text-ink", className)}
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      <ScenePatterns pid={pid} />
      <IsoContext.Provider value={ctx}>{sortIso(children)}</IsoContext.Provider>
    </svg>
  );
}

export interface IsoGroupProps {
  /** World position of the group's origin. Children are positioned relative to it. */
  at?: Vec3;
  /** Footprint used to depth-sort the group as one object among its siblings. */
  size?: [number, number] | Vec3;
  /** Explicit sort key; overrides the one derived from `at` and `size`. */
  depth?: number;
  children?: React.ReactNode;
}

/** Move a set of parts together and sort them as one unit. Use it to build your own machines. */
export function IsoGroup({ at = [0, 0, 0], children }: IsoGroupProps) {
  const ctx = useIso();
  const value = useMemo(() => ({ ...ctx, offset: add(ctx.offset, at) }), [ctx, at[0], at[1], at[2]]);
  return (
    <g>
      <IsoContext.Provider value={value}>{sortIso(children)}</IsoContext.Provider>
    </g>
  );
}
