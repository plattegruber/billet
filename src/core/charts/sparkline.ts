import { TONE_VAR, type Tone } from "../status";
import { h } from "../vnode";
import { clamp, emptyChart, finite, linePath, texturePattern, type ChartFn } from "./kit";

export interface SparklineProps {
  data: number[];
  height?: number;
  tone?: Tone;
  /** Fill under the line with a hatch. Default true. */
  area?: boolean;
  /** Format the hovered value. */
  format?: (value: number, index: number) => string;
  /** Accessible summary, e.g. "Throughput, last 24 hours". */
  label: string;
}

/** A word-sized trend line. The last point is marked because "now" is the point that matters. */
export const sparkline: ChartFn<SparklineProps> = (
  { data: input, height = 36, tone = "neutral", area = true, format = String, label },
  { width, pointer, id },
) => {
  const data = input.filter(finite);
  if (!data.length) return emptyChart({ width, height, label });
  const pad = 4;
  const min = Math.min(...data),
    max = Math.max(...data);
  const span = max - min || 1;
  const last = data.length - 1;
  const x = (i: number) => pad + (i / Math.max(1, last)) * (width - pad * 2);
  const y = (v: number) => pad + (1 - (v - min) / span) * (height - pad * 2);
  const line = linePath(data.map((v, i) => [x(i), y(v)]));
  const color = TONE_VAR[tone];
  const hover = pointer ? clamp(Math.round(((pointer.x - pad) / (width - pad * 2)) * last), 0, last) : null;
  const at = hover ?? last;
  return {
    svg: h(
      "svg",
      {
        width,
        height,
        role: "img",
        "aria-label": `${label}: latest ${format(data[last], last)}, range ${format(min, 0)} to ${format(max, 0)}`,
        class: "block overflow-visible",
      },
      h("defs", null, texturePattern(id, "hatch", color, 4)),
      area && h("path", { d: `${line}L${x(last)} ${height}L${x(0)} ${height}Z`, fill: `url(#${id})`, opacity: 0.45 }),
      h("path", {
        d: line,
        fill: "none",
        stroke: color,
        "stroke-width": 1.5,
        "stroke-linejoin": "round",
        pathLength: 1,
        "stroke-dasharray": 1,
        class: "animate-draw",
      }),
      hover !== null &&
        h("line", {
          key: "x",
          x1: x(at),
          x2: x(at),
          y1: 0,
          y2: height,
          stroke: "var(--color-ink-3)",
          "stroke-width": 1,
        }),
      h("circle", {
        key: "dot",
        cx: x(at),
        cy: y(data[at]),
        r: 3,
        fill: hover === null ? "var(--color-signal)" : color,
        stroke: "var(--color-surface)",
        "stroke-width": 1.5,
      }),
    ),
    tip:
      hover === null
        ? undefined
        : { x: x(at), y: -6, flip: x(at) > width * 0.6, rows: [{ label: format(data[at], at) }] },
  };
};
