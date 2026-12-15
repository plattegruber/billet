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
   * For parts that move across the floor. Given the ground bounds of the scene's other objects in drawing
   * order, return the copies to draw instead of this one, each with the index of the object it is drawn after
   * (-1 = before them all). See `isoRover`, which shows one copy per position in the order that it passes through.
   */
  expand?: (objects: IsoBounds[]) => { after: number; part: IsoPart }[];
  /**
   * The box this part draws on screen, `[minX, minY, maxX, maxY]` in pixels, when it can reach past the scene's
   * world extent: something drawn at a fixed size whatever the `unit`, such as a label. The scene widens its frame
   * to hold it. Parts drawn in world units leave this out.
   */
  screen?: (ctx: IsoCtx) => ScreenBox;
}

/** A box on screen in pixels: `[minX, minY, maxX, maxY]`. */
export type ScreenBox = [number, number, number, number];

/** The union of the screen boxes of these parts and of the parts in their groups, or null when none has one. */
function screenOf(parts: IsoChild[], ctx: IsoCtx): ScreenBox | null {
  let box: ScreenBox | null = null;
  for (const p of flatten(parts)) {
    const b = p && p.screen?.(ctx);
    if (!b || !b.every(Number.isFinite)) continue;
    box = box ? [Math.min(box[0], b[0]), Math.min(box[1], b[1]), Math.max(box[2], b[2]), Math.max(box[3], b[3])] : b;
  }
  return box;
}

/** A part's footprint on the ground: its far corner and its near corner. */
export interface IsoBounds {
  min: [x: number, y: number];
  max: [x: number, y: number];
}

/** What a parts list accepts: a part, a list of parts (flattened), or a falsy value (skipped). */
export type IsoChild = IsoPart | null | undefined | false | IsoChild[];

const flatten = (parts: IsoChild[]): (IsoPart | null | undefined | false)[] =>
  parts.flatMap((p) => (Array.isArray(p) ? flatten(p) : [p]));

const depthOf = (p: IsoPart) => p.depth ?? p.at[0] + p.footprint[0] / 2 + p.at[1] + p.footprint[1] / 2 + p.at[2] * 0.01;
const boundsOf = (p: IsoPart): IsoBounds => ({
  min: [p.at[0], p.at[1]],
  max: [p.at[0] + p.footprint[0], p.at[1] + p.footprint[1]],
});

interface Sortable {
  p: IsoPart;
  i: number;
  depth: number;
  /** Identity for a generated copy of a moving part. */
  name?: string;
}

/**
 * Order objects back to front. Two objects whose footprints do not overlap are ordered exactly: whichever lies
 * wholly beyond the other's far edge (in x or in y) is behind it. Only overlapping footprints, and parts with
 * an explicit `depth`, fall back to comparing centre points.
 */
function orderObjects(items: Sortable[]): Sortable[] {
  const EPS = 1e-6;
  const byDepth = (a: Sortable, b: Sortable) => a.depth - b.depth || a.i - b.i;
  const bounds = items.map((s) => boundsOf(s.p));
  // before[b] = how many objects must be drawn before b; after[a] = the objects that wait for a
  const before = items.map(() => 0);
  const after = items.map((): number[] => []);
  for (let a = 0; a < items.length; a++) {
    for (let b = a + 1; b < items.length; b++) {
      const A = bounds[a],
        B = bounds[b];
      let first: number | null;
      if (items[a].p.depth !== undefined || items[b].p.depth !== undefined)
        first = byDepth(items[a], items[b]) <= 0 ? a : b;
      else {
        const aBehind = A.max[0] <= B.min[0] + EPS || A.max[1] <= B.min[1] + EPS;
        const bBehind = B.max[0] <= A.min[0] + EPS || B.max[1] <= A.min[1] + EPS;
        if (aBehind && bBehind)
          first = null; // side by side: they cannot overlap on screen
        else if (aBehind) first = a;
        else if (bBehind) first = b;
        else first = byDepth(items[a], items[b]) <= 0 ? a : b;
      }
      if (first === null) continue;
      const second = first === a ? b : a;
      after[first].push(second);
      before[second]++;
    }
  }
  const out: Sortable[] = [];
  const left = new Set(items.map((_, k) => k));
  while (left.size) {
    const ready = [...left].filter((k) => before[k] === 0);
    // a cycle (three objects each partly in front of the next) has no right answer: take the furthest
    const next = (ready.length ? ready : [...left]).reduce((best, k) =>
      byDepth(items[k], items[best]) < 0 ? k : best,
    );
    left.delete(next);
    out.push(items[next]);
    for (const k of after[next]) before[k]--;
  }
  return out;
}

/** Painter's algorithm: lower layers first; within the object layer, back to front. */
function sortParts(parts: IsoChild[]): Sortable[] {
  const flat = flatten(parts)
    .filter((p): p is IsoPart => !!p)
    .map((p, i) => ({ p, i, depth: depthOf(p) }));
  const fixed = flat.filter((s) => !s.p.expand);
  const below = fixed
    .filter((s) => s.p.layer < 0)
    .sort((a, b) => a.p.layer - b.p.layer || a.depth - b.depth || a.i - b.i);
  const above = fixed
    .filter((s) => s.p.layer > 0)
    .sort((a, b) => a.p.layer - b.p.layer || a.depth - b.depth || a.i - b.i);
  const objects = orderObjects(fixed.filter((s) => s.p.layer === 0));
  // moving parts slot their copies in between the objects
  const slots = new Map<number, Sortable[]>();
  const bounds = objects.map((s) => boundsOf(s.p));
  for (const mover of flat.filter((s) => s.p.expand)) {
    mover.p.expand!(bounds).forEach(({ after, part }, n) => {
      const at = Math.max(-1, Math.min(objects.length - 1, after));
      // a copy without a key of its own is named after its part and its slot, so it survives re-sorting
      const copy = { p: part, i: mover.i + n / 1000, depth: 0, name: `${mover.i}@${after}` };
      slots.set(at, [...(slots.get(at) ?? []), copy]);
    });
  }
  return [...below, ...(slots.get(-1) ?? []), ...objects.flatMap((s, k) => [s, ...(slots.get(k) ?? [])]), ...above];
}

/** The order a scene will draw these parts in, back to front. Useful for testing a part you wrote. */
export function drawOrder(parts: IsoChild[]): IsoPart[] {
  return sortParts(parts).map((s) => s.p);
}

function renderParts(parts: IsoChild[], ctx: IsoCtx) {
  return sortParts(parts).map(({ p, i, name }) => {
    const node = p.render(ctx);
    // prefixes keep a caller's key apart from the generated ones
    node.key = p.key !== undefined ? `k:${p.key}` : `p:${name ?? i}`;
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
  return {
    at,
    footprint: size,
    layer: 0,
    depth,
    key,
    render: (ctx) => h("g", null, renderParts(parts, { ...ctx, offset: add(ctx.offset, at) })),
    screen: (ctx) =>
      screenOf(parts, { ...ctx, offset: add(ctx.offset, at) }) ?? [Infinity, Infinity, -Infinity, -Infinity],
  };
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
        h(
          "pattern",
          { id: `${pid}-hatch-${tone}`, width: 5, height: 5, ...diag },
          h("line", { x1: 0, y1: 0, x2: 0, y2: 5, ...line }),
        ),
        h(
          "pattern",
          { id: `${pid}-dense-${tone}`, width: 3, height: 3, ...diag },
          h("line", { x1: 0, y1: 0, x2: 0, y2: 3, ...line }),
        ),
        h(
          "pattern",
          { id: `${pid}-cross-${tone}`, width: 5, height: 5, ...diag },
          h("line", { x1: 0, y1: 0, x2: 0, y2: 5, ...line }),
          h("line", { x1: 0, y1: 0, x2: 5, y2: 0, ...line }),
        ),
        h(
          "pattern",
          { id: `${pid}-dots-${tone}`, width: 6, height: 6, patternUnits: "userSpaceOnUse" },
          h("circle", { cx: 3, cy: 3, r: 0.9, fill: color }),
        ),
      ];
    }),
  );
}

export interface IsoSceneProps {
  /** World bounds to frame: [width along x, depth along y, height along z]. */
  extent: Vec3;
  /** The parts to draw, in any order: the scene depth-sorts them. Falsy entries are skipped; nested lists are flattened. */
  parts: IsoChild[];
  /** Pixels per world unit. Default 32. With `fit`, how large labels are against the machines. */
  unit?: number;
  /** Extra screen-space margin in px. */
  padding?: number;
  /** Accessible description of what the scene shows. Required: the drawing itself is not readable by assistive tech. */
  label: string;
  /** Fill the container's width at any size, growing as well as shrinking; labels scale with the drawing. */
  fit?: boolean;
  /**
   * Some parts select something (`selectButton`): the scene is a group of those buttons, named by `label`, and the
   * rest of the drawing is hidden from assistive technology. Set by the shell when `onSelect` is passed.
   */
  selectable?: boolean;
  class?: string;
}

/** Whether a drawn part holds something the keyboard reaches. */
const reachable = (node: VNode): boolean =>
  "tabindex" in node.attrs ||
  (node.tag === "a" && "href" in node.attrs) ||
  node.children.some((c) => typeof c !== "string" && reachable(c));

/**
 * The canvas for isometric parts. Give it the world bounds to frame and a list of parts; it works out the
 * viewBox, supplies the textures and depth-sorts. `id` must be unique in the document (shells pass one).
 */
export function isoScene(
  { extent, parts, unit = 32, padding = 16, label, fit, selectable, class: className }: IsoSceneProps,
  id: string,
): VNode {
  const [w, d, hgt] = extent;
  const pid = id.replace(/[^a-zA-Z0-9_-]/g, "");
  const ctx: IsoCtx = { unit, pid, offset: [0, 0, 0] };
  // the world extent, widened to hold what is drawn at a fixed size (labels), with the same margin all round
  const drawn = screenOf(parts, ctx);
  const minX = Math.min(-d * ISO_COS * unit, drawn ? drawn[0] : Infinity) - padding;
  const maxX = Math.max(w * ISO_COS * unit, drawn ? drawn[2] : -Infinity) + padding;
  const minY = Math.min(-hgt * unit, drawn ? drawn[1] : Infinity) - padding;
  const maxY = Math.max((w + d) * ISO_SIN * unit, drawn ? drawn[3] : -Infinity) + padding;
  return h(
    "svg",
    {
      role: selectable ? "group" : "img",
      "aria-label": label,
      viewBox: `${minX.toFixed(1)} ${minY.toFixed(1)} ${(maxX - minX).toFixed(1)} ${(maxY - minY).toFixed(1)}`,
      // the natural size, shrinking to fit; or as wide as the container, with the height that keeps the shape
      width: fit ? undefined : Math.round(maxX - minX),
      class: `${fit ? "block h-auto w-full" : "block h-auto max-w-full"} text-ink${className ? ` ${className}` : ""}`,
      "stroke-linejoin": "round",
      "stroke-linecap": "round",
    },
    scenePatterns(pid),
    selectable
      ? renderParts(parts, ctx).map((node) =>
          reachable(node) ? node : { ...node, attrs: { ...node.attrs, "aria-hidden": "true" } },
        )
      : renderParts(parts, ctx),
  );
}
