import { useId, useState } from "react";
import { cn } from "@/lib/cn";
import { useMeasure } from "@/lib/use-measure";
import { ChartTip, niceMax, niceTicks, TexturePattern } from "./chart-kit";

export interface TrendSeries {
  id: string;
  label: string;
  data: number[];
}

export interface TrendChartProps extends Omit<React.HTMLAttributes<HTMLDivElement>, "children"> {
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

const SERIES_COLOR = ["var(--color-series-1)", "var(--color-series-2)", "var(--color-series-3)", "var(--color-series-4)"];
const SERIES_DASH = [undefined, undefined, "5 3", "2 3"];

/**
 * Time series on one axis. The first series gets a hatched area (it is the subject);
 * the others are lines. Series are named at their right-hand end, not in a detached legend.
 */
export function TrendChart({ series, xLabels, height = 220, target, format = (v) => String(v), label, className, ...props }: TrendChartProps) {
  const [ref, width] = useMeasure(640);
  const id = useId();
  const [hover, setHover] = useState<number | null>(null);
  const shown = series.slice(0, 4);
  const n = Math.max(...shown.map((s) => s.data.length));
  const m = { t: 12, r: 76, b: 24, l: 36 };
  const iw = Math.max(10, width - m.l - m.r), ih = height - m.t - m.b;
  const top = niceMax(Math.max(target?.value ?? 0, ...shown.flatMap((s) => s.data)));
  const x = (i: number) => m.l + (i / Math.max(1, n - 1)) * iw;
  const y = (v: number) => m.t + (1 - v / top) * ih;
  const path = (d: number[]) => d.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join("");
  const ticks = niceTicks(top);
  const xStep = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(iw / 72))));

  // Nudge end labels apart so they never overlap.
  const ends = shown
    .map((s, i) => ({ i, s, y: y(s.data[s.data.length - 1]) }))
    .sort((a, b) => a.y - b.y);
  for (let k = 1; k < ends.length; k++) ends[k].y = Math.max(ends[k].y, ends[k - 1].y + 13);

  return (
    <div
      {...props}
      ref={ref}
      className={cn("relative w-full", className)}
      onPointerMove={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        const t = (e.clientX - r.left - m.l) / iw;
        setHover(t < -0.03 || t > 1.03 ? null : Math.min(n - 1, Math.max(0, Math.round(t * (n - 1)))));
      }}
      onPointerLeave={() => setHover(null)}
    >
      <svg width={width} height={height} role="img" aria-label={label} className="block">
        <defs><TexturePattern id={id} kind="hatch" color={SERIES_COLOR[0]} gap={5} /></defs>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={m.l} x2={m.l + iw} y1={y(t)} y2={y(t)} stroke="var(--color-line)" strokeDasharray={t === 0 ? undefined : "1 3"} />
            <text x={m.l - 6} y={y(t) + 3.5} textAnchor="end" className="num fill-ink-3 text-[10px]">{format(t)}</text>
          </g>
        ))}
        {xLabels.map((l, i) => i % xStep === 0 && (
          <text key={i} x={x(i)} y={height - 6} textAnchor="middle" className="num fill-ink-3 text-[10px]">{l}</text>
        ))}
        {shown[0] && <path d={`${path(shown[0].data)}L${x(shown[0].data.length - 1)} ${y(0)}L${x(0)} ${y(0)}Z`} fill={`url(#${id})`} opacity="0.4" />}
        {target && (
          <g>
            <line x1={m.l} x2={m.l + iw} y1={y(target.value)} y2={y(target.value)} stroke="var(--color-ink)" strokeWidth="1" strokeDasharray="6 3" />
            <text x={m.l + 4} y={y(target.value) - 4} className="label fill-ink text-[10px]">{target.label}</text>
          </g>
        )}
        {shown.map((s, i) => (
          <path key={s.id} d={path(s.data)} fill="none" stroke={SERIES_COLOR[i]} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" strokeDasharray={SERIES_DASH[i]} />
        ))}
        {ends.map(({ i, s, y: ly }) => (
          <g key={s.id}>
            <circle cx={x(s.data.length - 1)} cy={y(s.data[s.data.length - 1])} r="3.5" fill={SERIES_COLOR[i]} stroke="var(--color-surface)" strokeWidth="2" />
            <text x={m.l + iw + 9} y={ly + 3.5} className="label fill-ink text-[10px]">{s.label}</text>
          </g>
        ))}
        {hover !== null && (
          <g>
            <line x1={x(hover)} x2={x(hover)} y1={m.t} y2={m.t + ih} stroke="var(--color-ink)" strokeWidth="1" />
            {shown.map((s, i) => s.data[hover] !== undefined && (
              <circle key={s.id} cx={x(hover)} cy={y(s.data[hover])} r="4" fill="var(--color-surface)" stroke={SERIES_COLOR[i]} strokeWidth="2" />
            ))}
          </g>
        )}
      </svg>
      {hover !== null && (
        <ChartTip x={x(hover)} y={m.t} flip={x(hover) > width * 0.55}>
          <div className="opacity-70">{xLabels[hover]}</div>
          {shown.map((s, i) => (
            <div key={s.id} className="flex items-center gap-1.5">
              <span className="inline-block h-0.5 w-2.5" style={{ background: SERIES_COLOR[i] }} />
              <span>{s.label}</span>
              <span className="ml-auto pl-3 font-semibold">{s.data[hover] === undefined ? "–" : format(s.data[hover])}</span>
            </div>
          ))}
        </ChartTip>
      )}
      <div className="sr-only"><table>
        <caption>{label}</caption>
        <thead><tr><th>Time</th>{shown.map((s) => <th key={s.id}>{s.label}</th>)}</tr></thead>
        <tbody>
          {xLabels.map((l, i) => <tr key={i}><td>{l}</td>{shown.map((s) => <td key={s.id}>{s.data[i]}</td>)}</tr>)}
        </tbody>
      </table></div>
    </div>
  );
}
