import { TONE_VAR, type Tone } from "../status";
import { h, type VNode } from "../vnode";
import { ISO_COS, ISO_SIN, add, type Vec3 } from "./projection";

/** What a part needs in order to draw itself. */
export interface IsoCtx {
  /** Pixels per world unit. */
  unit: number;
  /** Prefix of the scene's texture pattern ids: `url(#${pid}-hatch-signal)`. */
  pid: string;
  /** World offset contributed by enclosing groups. Add it to your own position before projecting. */
  offset: Vec3;
}

/**
 * Anything that can be placed in a scene. The built-in parts (`isoBox`, `isoStation` …) return these;
 * to make your own, return one from a function, usually by combining built-in parts with `isoGroup`.
 */
export interface IsoPart {
  /** World position, used with `footprint` for depth sorting. */
  at: Vec3;
  /** Ground footprint [w, d] in world units. */
  footprint: [number, number];
  /** -2 = floor, -1 = ground markings, 0 = objects, 1 = overlay (labels). */
  layer: number;
  /** Explicit sort key; overrides the one derived from `at` and `footprint`. */
  depth?: number;
  /** Stable identity, so a part keeps its DOM (and running animations) when the list changes. */
  key?: string;
  render: (ctx: IsoCtx) => VNode;
  /**
   * For parts that move across the floor. Given the sort depths of the other objects in the scene, return
   * several parts to draw instead of this one (see `isoRover`, which shows one copy per depth band it crosses).
   */
  expand?: (depths: number[]) => IsoPart[];
}

/** What a parts list accepts: a part, a list of parts (flattened), or a falsy value (skipped). */
export type IsoChild = IsoPart | null | undefined | false | IsoChild[];

const flatten = (parts: IsoChild[]): (IsoPart | null | undefined | false)[] => parts.flatMap((p) => (Array.isArray(p) ? flatten(p) : [p]));

const depthOf = (p: IsoPart) => p.depth ?? p.at[0] + p.footprint[0] / 2 + p.at[1] + p.footprint[1] / 2 + p.at[2] * 0.01;

/** Painter's algorithm: lower layers first, then things further from the viewer (smaller x + y). */
function sortParts(parts: IsoChild[]) {
  const flat = flatten(parts).filter((p): p is IsoPart => !!p);
  const depths = flat.filter((p) => !p.expand && p.layer === 0 && p.footprint[0] + p.footprint[1] > 0).map(depthOf);
  return flat
    .flatMap((p) => (p.expand ? p.expand(depths) : [p]))
    .map((p, i) => ({ p, i, depth: depthOf(p) }))
    .sort((a, b) => a.p.layer - b.p.layer || a.depth - b.depth || a.i - b.i);
}

function renderParts(parts: IsoChild[], ctx: IsoCtx) {
  return sortParts(parts).map(({ p, i }) => {
    const node = p.render(ctx);
    node.key = p.key ?? `p${i}`;
    return node;
  });
}

export interface IsoGroupProps {
  /** World position of the group's origin. Parts inside are positioned relative to it. */
  at?: Vec3;
  /** Footprint [w, d] used to depth-sort the group as one object among its siblings. */
  size?: [number, number];
  depth?: number;
  key?: string;
}

/** Move a set of parts together and sort them as one unit. This is how you build your own machines. */
export function isoGroup({ at = [0, 0, 0], size = [0, 0], depth, key }: IsoGroupProps, parts: IsoChild[]): IsoPart {
  return { at, footprint: size, layer: 0, depth, key, render: (ctx) => h("g", null, renderParts(parts, { ...ctx, offset: add(ctx.offset, at) })) };
}

const TONES: Tone[] = ["neutral", "signal", "info", "ok", "warn", "fail"];

function scenePatterns(pid: string) {
  return h(
    "defs",
    null,
    TONES.map((tone) => {
      const color = tone === "neutral" ? "var(--color-ink-2)" : TONE_VAR[tone];
      const line = { stroke: color, "stroke-width": 1 };
      const diag = { patternUnits: "userSpaceOnUse", patternTransform: "rotate(45)" };
      return [
        h("pattern", { id: `${pid}-hatch-${tone}`, width: 5, height: 5, ...diag }, h("line", { x1: 0, y1: 0, x2: 0, y2: 5, ...line })),
        h("pattern", { id: `${pid}-dense-${tone}`, width: 3, height: 3, ...diag }, h("line", { x1: 0, y1: 0, x2: 0, y2: 3, ...line })),
        h("pattern", { id: `${pid}-cross-${tone}`, width: 5, height: 5, ...diag }, h("line", { x1: 0, y1: 0, x2: 0, y2: 5, ...line }), h("line", { x1: 0, y1: 0, x2: 5, y2: 0, ...line })),
        h("pattern", { id: `${pid}-dots-${tone}`, width: 6, height: 6, patternUnits: "userSpaceOnUse" }, h("circle", { cx: 3, cy: 3, r: 0.9, fill: color })),
      ];
    }),
  );
}

export interface IsoSceneProps {
  /** World bounds to frame: [width along x, depth along y, height along z]. */
  extent: Vec3;
  /** The parts to draw, in any order: the scene depth-sorts them. Falsy entries are skipped; nested lists are flattened. */
  parts: IsoChild[];
  /** Pixels per world unit. Default 32. */
  unit?: number;
  /** Extra screen-space margin in px. */
  padding?: number;
  /** Accessible description of what the scene shows. Required: the drawing itself is not readable by assistive tech. */
  label: string;
  class?: string;
}

/**
 * The canvas for isometric parts. Give it the world bounds to frame and a list of parts; it works out the
 * viewBox, supplies the textures and depth-sorts. `id` must be unique in the document (shells pass one).
 */
export function isoScene({ extent, parts, unit = 32, padding = 16, label, class: className }: IsoSceneProps, id: string): VNode {
  const [w, d, hgt] = extent;
  const minX = -d * ISO_COS * unit - padding;
  const maxX = w * ISO_COS * unit + padding;
  const minY = -hgt * unit - padding;
  const maxY = (w + d) * ISO_SIN * unit + padding;
  const pid = id.replace(/[^a-zA-Z0-9_-]/g, "");
  return h(
    "svg",
    {
      role: "img",
      "aria-label": label,
      viewBox: `${minX.toFixed(1)} ${minY.toFixed(1)} ${(maxX - minX).toFixed(1)} ${(maxY - minY).toFixed(1)}`,
      width: Math.round(maxX - minX),
      class: `block h-auto max-w-full text-ink${className ? ` ${className}` : ""}`,
      "stroke-linejoin": "round",
      "stroke-linecap": "round",
    },
    scenePatterns(pid),
    renderParts(parts, { unit, pid, offset: [0, 0, 0] }),
  );
}
