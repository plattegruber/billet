import { useMemo, useState } from "react";
import { cn } from "@/lib/cn";
import { formatDuration } from "@/lib/format";
import { useMeasure } from "@/lib/use-measure";
import { ChartTip, niceMax } from "./chart-kit";

export interface CycleStripProps extends Omit<React.HTMLAttributes<HTMLDivElement>, "children"> {
  /** One value per completed unit of work (seconds by default). */
  values: number[];
  /** Service limit. Points beyond it are drawn hollow in the fail tone. */
  limit?: number;
  height?: number;
  format?: (value: number) => string;
  /** Accessible summary. */
  label: string;
}

function quantile(sorted: number[], q: number) {
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos), hi = Math.ceil(pos);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

/**
 * Every unit of work as a dot along a time axis, stacked where they pile up.
 * You see the whole distribution — the typical case (p50), the tail (p95) and each straggler by itself.
 */
export function CycleStrip({ values, limit, height = 120, format = formatDuration, label, className, ...props }: CycleStripProps) {
  const [ref, width] = useMeasure(480);
  const [hover, setHover] = useState<number | null>(null);
  const m = { t: 18, b: 22, l: 6, r: 6 };
  const r = 3;
  const iw = Math.max(10, width - m.l - m.r);
  const cy = m.t + (height - m.t - m.b) / 2;

  const { dots, p50, p95, top } = useMemo(() => {
    const sorted = [...values].sort((a, b) => a - b);
    const peak = Math.max(sorted[sorted.length - 1] ?? 1, limit ?? 0);
    // Durations get a clock-friendly axis (multiples of 4 minutes → 1-minute ticks and up).
    const top = format === formatDuration && peak > 240 ? Math.ceil(peak / 1200) * 1200 : niceMax(peak);
    const bins = new Map<number, number>();
    const dots = sorted.map((v) => {
      const bin = Math.round(((v / top) * iw) / (r * 2 + 1));
      const k = bins.get(bin) ?? 0;
      bins.set(bin, k + 1);
      // stack outward from the centre line: 0, -1, +1, -2, +2 …
      const step = Math.ceil(k / 2) * (k % 2 ? -1 : 1);
      return { v, x: m.l + bin * (r * 2 + 1), y: cy + step * (r * 2 + 1) };
    });
    return { dots, top, p50: sorted.length ? quantile(sorted, 0.5) : 0, p95: sorted.length ? quantile(sorted, 0.95) : 0 };
  }, [values, limit, iw, cy, m.l, format]);

  const x = (v: number) => m.l + (v / top) * iw;
  const hd = hover !== null ? dots[hover] : null;
  const close = Math.abs(x(p95) - x(p50)) < 110;

  return (
    <div {...props} ref={ref} className={cn("relative w-full", className)} onPointerLeave={() => setHover(null)}>
      <svg width={width} height={height} role="img" aria-label={`${label}: ${values.length} items, median ${format(p50)}, 95th percentile ${format(p95)}`} className="block">
        <line x1={m.l} x2={m.l + iw} y1={height - m.b} y2={height - m.b} stroke="var(--color-ink)" />
        {[0, 0.25, 0.5, 0.75, 1].map((t) => (
          <g key={t}>
            <line x1={x(t * top)} x2={x(t * top)} y1={height - m.b} y2={height - m.b + 4} stroke="var(--color-ink)" />
            <text x={x(t * top)} y={height - 5} textAnchor={t === 0 ? "start" : t === 1 ? "end" : "middle"} className="num fill-ink-3 text-[10px]">{format(t * top)}</text>
          </g>
        ))}
        {limit !== undefined && (
          <g>
            <rect x={x(limit)} y={m.t} width={Math.max(0, m.l + iw - x(limit))} height={height - m.t - m.b} fill="var(--color-fail)" opacity="0.07" />
            <line x1={x(limit)} x2={x(limit)} y1={m.t - 4} y2={height - m.b} stroke="var(--color-fail)" strokeWidth="1.5" />
            <text x={x(limit) + 5} y={height - m.b - 6} className="label fill-fail text-[10px]">Limit {format(limit)}</text>
          </g>
        )}
        {([["p50", p50, undefined], ["p95", p95, "3 2"]] as const).map(([name, v, dash]) => (
          <g key={name}>
            <line x1={x(v)} x2={x(v)} y1={m.t} y2={height - m.b} stroke="var(--color-ink)" strokeWidth="1" strokeDasharray={dash} />
            <text x={x(v)} y={m.t - 5} textAnchor={close ? (name === "p50" ? "end" : "start") : "middle"} className="label fill-ink text-[10px]">{name} {format(v)}</text>
          </g>
        ))}
        {dots.map((d, i) => {
          const over = limit !== undefined && d.v > limit;
          return (
            <circle
              key={i}
              cx={d.x}
              cy={d.y}
              r={hover === i ? r + 1.5 : r}
              fill={over ? "var(--color-surface)" : "var(--color-series-1)"}
              stroke={over ? "var(--color-fail)" : "var(--color-surface)"}
              strokeWidth={over ? 1.5 : 1}
              onPointerEnter={() => setHover(i)}
              style={{ transition: "r 120ms" }}
            />
          );
        })}
      </svg>
      {hd && <ChartTip x={hd.x} y={hd.y - 26} flip={hd.x > width * 0.6}>{format(hd.v)}</ChartTip>}
    </div>
  );
}
