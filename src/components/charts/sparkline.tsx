import { useId, useState } from "react";
import { cn } from "@/lib/cn";
import { TONE_VAR, type Tone } from "@/lib/status";
import { useMeasure } from "@/lib/use-measure";
import { ChartTip, TexturePattern } from "./chart-kit";

export interface SparklineProps extends Omit<React.HTMLAttributes<HTMLDivElement>, "children"> {
  data: number[];
  height?: number;
  tone?: Tone;
  /** Fill under the line with a hatch. */
  area?: boolean;
  /** Format the hovered value. */
  format?: (value: number, index: number) => string;
  /** Accessible summary, e.g. "Throughput, last 24 hours". */
  label: string;
}

/** A word-sized trend line. The last point is marked because "now" is the point that matters. */
export function Sparkline({ data, height = 36, tone = "neutral", area = true, format = (v) => String(v), label, className, ...props }: SparklineProps) {
  const [ref, width] = useMeasure();
  const id = useId();
  const [hover, setHover] = useState<number | null>(null);
  const pad = 4;
  const min = Math.min(...data), max = Math.max(...data);
  const span = max - min || 1;
  const x = (i: number) => pad + (i / Math.max(1, data.length - 1)) * (width - pad * 2);
  const y = (v: number) => pad + (1 - (v - min) / span) * (height - pad * 2);
  const line = data.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join("");
  const color = TONE_VAR[tone];
  const last = data.length - 1;
  const at = hover ?? last;

  return (
    <div
      {...props}
      ref={ref}
      className={cn("relative w-full", className)}
      onPointerMove={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        const t = (e.clientX - r.left - pad) / (width - pad * 2);
        setHover(Math.min(last, Math.max(0, Math.round(t * last))));
      }}
      onPointerLeave={() => setHover(null)}
    >
      <svg width={width} height={height} role="img" aria-label={`${label}: latest ${format(data[last], last)}, range ${format(min, 0)} to ${format(max, 0)}`} className="block overflow-visible">
        <defs><TexturePattern id={id} kind="hatch" color={color} gap={4} /></defs>
        {area && <path d={`${line}L${x(last)} ${height}L${x(0)} ${height}Z`} fill={`url(#${id})`} opacity="0.45" />}
        <path d={line} fill="none" stroke={color} strokeWidth="1.5" strokeLinejoin="round" pathLength={1} strokeDasharray="1" className="animate-draw" />
        {hover !== null && <line x1={x(at)} x2={x(at)} y1={0} y2={height} stroke="var(--color-ink-3)" strokeWidth="1" />}
        <circle cx={x(at)} cy={y(data[at])} r="3" fill={hover === null ? "var(--color-signal)" : color} stroke="var(--color-surface)" strokeWidth="1.5" />
      </svg>
      {hover !== null && <ChartTip x={x(at)} y={-6} flip={x(at) > width * 0.6}>{format(data[at], at)}</ChartTip>}
    </div>
  );
}
