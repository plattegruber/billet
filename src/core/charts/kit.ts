import { h, type VNode } from "../vnode";

/** What a shell hands a chart function on every render. */
export interface ChartEnv {
  /** Available width in px (the shell measures its host element). */
  width: number;
  /** Pointer position relative to the chart's top-left, or null when not hovering. */
  pointer: { x: number; y: number } | null;
  /** A document-unique id prefix for patterns and clip paths. */
  id: string;
}

export interface ChartTip {
  x: number;
  y: number;
  /** Put the bubble to the left of the anchor (near the right edge). */
  flip?: boolean;
  title?: string;
  rows: { color?: string; label: string; value?: string }[];
}

export interface ChartTable {
  caption: string;
  head?: string[];
  rows: string[][];
}

/** What a chart function returns: the drawing, plus the hover readout and screen-reader table for the shell to render. */
export interface ChartModel {
  svg: VNode;
  tip?: ChartTip;
  table?: ChartTable;
}

/** Every chart is a pure function of its props and the environment. */
export type ChartFn<P> = (props: P, env: ChartEnv) => ChartModel;

/** Classes for the hover readout bubble shared by all charts. */
export const CHART_TIP_CLASS =
  "num pointer-events-none absolute z-10 rounded-xs bg-ink px-1.5 py-1 text-[11px] leading-4 whitespace-nowrap text-paper";

/** An SVG texture fill. Put it in <defs>; reference with fill="url(#id)". */
export function texturePattern(id: string, kind: "hatch" | "cross" | "dots", color: string, gap = 5): VNode {
  if (kind === "dots") {
    return h(
      "pattern",
      { id, width: gap, height: gap, patternUnits: "userSpaceOnUse" },
      h("circle", { cx: gap / 2, cy: gap / 2, r: 0.8, fill: color }),
    );
  }
  return h(
    "pattern",
    { id, width: gap, height: gap, patternUnits: "userSpaceOnUse", patternTransform: "rotate(45)" },
    h("line", { x1: 0, y1: 0, x2: 0, y2: gap, stroke: color, "stroke-width": 1.2 }),
    kind === "cross" && h("line", { x1: 0, y1: 0, x2: gap, y2: 0, stroke: color, "stroke-width": 1.2 }),
  );
}

/** Round a max value up to a clean axis bound: 87 → 100, 412 → 500, 0.34 → 0.4. */
export function niceMax(max: number) {
  if (max <= 0) return 1;
  const pow = 10 ** Math.floor(Math.log10(max));
  const n = max / pow;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 4 ? 4 : n <= 5 ? 5 : 10) * pow;
}

/** Evenly spaced, round tick values from 0 to a `niceMax` bound. */
export function niceTicks(top: number) {
  const n = top / 10 ** Math.floor(Math.log10(top));
  const steps = Math.abs(n - 2) < 1e-9 || Math.abs(n - 4) < 1e-9 ? 4 : 5;
  return Array.from({ length: steps + 1 }, (_, i) => +((top * i) / steps).toPrecision(6));
}

export const linePath = (pts: [number, number][]) =>
  pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join("");
export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
