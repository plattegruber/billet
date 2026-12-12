import { TONE_VAR, type Tone } from "../status";
import { h } from "../vnode";
import { clamp, finite, texturePattern, type ChartFn } from "./kit";

export interface YieldGaugeProps {
  /** 0–1: share of work that passed. */
  value: number;
  /** 0–1: where the needle should be. Below target the arc turns to the warn tone, then fail. */
  target?: number;
  label: string;
  /** Text under the number, e.g. "412 of 441 merged". */
  caption?: string;
  /** Width in px. Default 220. */
  size?: number;
}

/**
 * First-pass yield as a dial. The good share is a solid arc; the lost share is cross-hatched scrap,
 * so the size of the problem is drawn, not just implied by absence.
 */
export const yieldGauge: ChartFn<YieldGaugeProps> = (
  { value, target: targetInput, label, caption, size = 220 },
  { id },
) => {
  // No measurement yet (0 of 0 is NaN): an empty dial that says so, not "NaN%".
  const known = finite(value);
  const v = known ? clamp(value, 0, 1) : 0;
  const target = finite(targetInput) ? clamp(targetInput, 0, 1) : undefined;
  const r = 80,
    cx = 100,
    cy = 96,
    sw = 14;
  const len = Math.PI * r;
  const tone: Tone = !known
    ? "neutral"
    : target !== undefined && v < target
      ? v < target - 0.1
        ? "fail"
        : "warn"
      : "ok";
  const arc = `M${cx - r} ${cy}A${r} ${r} 0 0 1 ${cx + r} ${cy}`;
  const pt = (t: number, rad: number) => {
    const a = Math.PI * (1 - t);
    return [cx + Math.cos(a) * rad, cy - Math.sin(a) * rad] as const;
  };
  const ticks = Array.from({ length: 11 }, (_, i) => {
    const [x1, y1] = pt(i / 10, r - sw / 2 - 3);
    const [x2, y2] = pt(i / 10, r - sw / 2 - (i % 5 === 0 ? 9 : 6));
    return h("line", { x1, y1, x2, y2, stroke: "var(--color-ink-3)", "stroke-width": 1 });
  });
  let needle = null;
  if (target !== undefined) {
    const [x1, y1] = pt(target, r - sw / 2 - 1);
    const [x2, y2] = pt(target, r + sw / 2 + 6);
    const [tx, ty] = pt(target, r + sw / 2 + 12);
    needle = h(
      "g",
      null,
      h("line", { x1, y1, x2, y2, stroke: "var(--color-ink)", "stroke-width": 2 }),
      h(
        "text",
        { x: tx, y: ty, "text-anchor": target > 0.5 ? "start" : "end", class: "label fill-ink-2 text-[9px]" },
        Math.round(target * 100),
      ),
    );
  }
  return {
    svg: h(
      "svg",
      {
        viewBox: `-16 -8 232 ${caption ? 138 : 122}`,
        width: size,
        role: "img",
        "aria-label": `${label}: ${known ? `${(v * 100).toFixed(1)}%` : "no data yet"}${target !== undefined ? `, target ${Math.round(target * 100)}%` : ""}`,
        class: "block h-auto max-w-full",
      },
      h("defs", null, texturePattern(id, "cross", "var(--color-ink-3)", 4)),
      // scrap: the whole track, hatched
      h("path", { d: arc, fill: "none", stroke: "var(--color-sunk)", "stroke-width": sw }),
      h("path", { d: arc, fill: "none", stroke: `url(#${id})`, "stroke-width": sw }),
      // yield
      h("path", {
        d: arc,
        fill: "none",
        stroke: TONE_VAR[tone],
        "stroke-width": sw,
        "stroke-dasharray": `${len} ${len}`,
        "stroke-dashoffset": len * (1 - v),
        style: { transition: "stroke-dashoffset 700ms var(--ease-snap), stroke 300ms" },
      }),
      h("path", {
        d: `M${cx - r - sw / 2} ${cy}A${r + sw / 2} ${r + sw / 2} 0 0 1 ${cx + r + sw / 2} ${cy}`,
        fill: "none",
        stroke: "var(--color-ink)",
        "stroke-width": 1,
      }),
      ticks,
      needle,
      h("text", { x: cx, y: 58, "text-anchor": "middle", class: "label fill-ink-3 text-[10px]" }, label),
      h(
        "text",
        { x: cx, y: 90, "text-anchor": "middle", class: "num fill-ink text-[30px] font-medium" },
        known ? (v * 100).toFixed(1) : "–",
        known && h("tspan", { class: "fill-ink-3 text-[13px] font-normal", dx: 1 }, "%"),
      ),
      caption && h("text", { x: cx, y: 118, "text-anchor": "middle", class: "num fill-ink-3 text-[10px]" }, caption),
    ),
  };
};
