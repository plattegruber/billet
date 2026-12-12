import { h } from "../vnode";
import { clamp, emptyChart, linePath, niceMax, niceTicks, texturePattern, type ChartFn } from "./kit";

export interface TrendSeries {
  id: string;
  label: string;
  data: number[];
}

export interface TrendChartProps {
  /** 1–4 series sharing one y-axis. Colours are assigned by position and never reshuffled. */
  series: TrendSeries[];
  /** One label per data point. A handful are shown on the axis; all appear in the tooltip. */
  xLabels: string[];
  height?: number;
  /** Horizontal reference line (an SLA, a budget, a target rate). */
  target?: { value: number; label: string };
  format?: (value: number) => string;
  /** Accessible summary of what the chart shows. */
  label: string;
}

const SERIES_COLOR = [
  "var(--color-series-1)",
  "var(--color-series-2)",
  "var(--color-series-3)",
  "var(--color-series-4)",
];
const SERIES_DASH = [undefined, undefined, "5 3", "2 3"];

/**
 * Time series on one axis. The first series gets a hatched area (it is the subject); the others are lines.
 * Series are named at their right-hand end, not in a detached legend.
 */
export const trendChart: ChartFn<TrendChartProps> = (
  { series, xLabels, height = 220, target, format = String, label },
  { width, pointer, id },
) => {
  const shown = series.slice(0, 4);
  const n = Math.max(0, ...shown.map((s) => s.data.length));
  if (n === 0) return emptyChart({ width, height, label });
  // A series with no points yet keeps its colour slot and its table column, but draws nothing.
  const drawn = shown.map((s, i) => ({ s, i })).filter(({ s }) => s.data.length > 0);
  const m = { t: 12, r: 76, b: 24, l: 36 };
  const iw = Math.max(10, width - m.l - m.r),
    ih = height - m.t - m.b;
  const top = niceMax(Math.max(target?.value ?? 0, ...shown.flatMap((s) => s.data)));
  const x = (i: number) => m.l + (i / Math.max(1, n - 1)) * iw;
  const y = (v: number) => m.t + (1 - v / top) * ih;
  const path = (d: number[]) => linePath(d.map((v, i) => [x(i), y(v)]));
  const xStep = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(iw / 72))));
  const t = pointer ? (pointer.x - m.l) / iw : null;
  const hover = t === null || t < -0.03 || t > 1.03 ? null : clamp(Math.round(t * (n - 1)), 0, n - 1);

  // Nudge end labels apart so they never overlap.
  const ends = drawn.map(({ s, i }) => ({ i, s, y: y(s.data[s.data.length - 1]) })).sort((a, b) => a.y - b.y);
  for (let k = 1; k < ends.length; k++) ends[k].y = Math.max(ends[k].y, ends[k - 1].y + 13);

  return {
    svg: h(
      "svg",
      { width, height, role: "img", "aria-label": label, class: "block" },
      h("defs", null, texturePattern(id, "hatch", SERIES_COLOR[0], 5)),
      niceTicks(top).map((v) =>
        h(
          "g",
          { key: `t${v}` },
          h("line", {
            x1: m.l,
            x2: m.l + iw,
            y1: y(v),
            y2: y(v),
            stroke: "var(--color-line)",
            "stroke-dasharray": v === 0 ? undefined : "1 3",
          }),
          h(
            "text",
            { x: m.l - 6, y: y(v) + 3.5, "text-anchor": "end", class: "num fill-ink-3 text-[10px]" },
            format(v),
          ),
        ),
      ),
      xLabels.map(
        (l, i) =>
          i % xStep === 0 &&
          h(
            "text",
            { key: `x${i}`, x: x(i), y: height - 6, "text-anchor": "middle", class: "num fill-ink-3 text-[10px]" },
            l,
          ),
      ),
      shown[0]?.data.length > 0 &&
        h("path", {
          key: "area",
          d: `${path(shown[0].data)}L${x(shown[0].data.length - 1)} ${y(0)}L${x(0)} ${y(0)}Z`,
          fill: `url(#${id})`,
          opacity: 0.4,
        }),
      target &&
        h(
          "g",
          { key: "target" },
          h("line", {
            x1: m.l,
            x2: m.l + iw,
            y1: y(target.value),
            y2: y(target.value),
            stroke: "var(--color-ink)",
            "stroke-width": 1,
            "stroke-dasharray": "6 3",
          }),
          h("text", { x: m.l + 4, y: y(target.value) - 4, class: "label fill-ink text-[10px]" }, target.label),
        ),
      drawn.map(({ s, i }) =>
        h("path", {
          key: `l${s.id}`,
          d: path(s.data),
          fill: "none",
          stroke: SERIES_COLOR[i],
          "stroke-width": 2,
          "stroke-linejoin": "round",
          "stroke-linecap": "round",
          "stroke-dasharray": SERIES_DASH[i],
        }),
      ),
      ends.map(({ i, s, y: ly }) =>
        h(
          "g",
          { key: `e${s.id}` },
          h("circle", {
            cx: x(s.data.length - 1),
            cy: y(s.data[s.data.length - 1]),
            r: 3.5,
            fill: SERIES_COLOR[i],
            stroke: "var(--color-surface)",
            "stroke-width": 2,
          }),
          h("text", { x: m.l + iw + 9, y: ly + 3.5, class: "label fill-ink text-[10px]" }, s.label),
        ),
      ),
      hover !== null &&
        h(
          "g",
          { key: "hover" },
          h("line", {
            x1: x(hover),
            x2: x(hover),
            y1: m.t,
            y2: m.t + ih,
            stroke: "var(--color-ink)",
            "stroke-width": 1,
          }),
          shown.map(
            (s, i) =>
              s.data[hover] !== undefined &&
              h("circle", {
                key: s.id,
                cx: x(hover),
                cy: y(s.data[hover]),
                r: 4,
                fill: "var(--color-surface)",
                stroke: SERIES_COLOR[i],
                "stroke-width": 2,
              }),
          ),
        ),
    ),
    tip:
      hover === null
        ? undefined
        : {
            x: x(hover),
            y: m.t,
            flip: x(hover) > width * 0.55,
            title: xLabels[hover],
            rows: shown.map((s, i) => ({
              color: SERIES_COLOR[i],
              label: s.label,
              value: s.data[hover] === undefined ? "–" : format(s.data[hover]),
            })),
          },
    table: {
      caption: label,
      head: ["Time", ...shown.map((s) => s.label)],
      rows: xLabels.map((l, i) => [l, ...shown.map((s) => String(s.data[i] ?? ""))]),
    },
  };
};
