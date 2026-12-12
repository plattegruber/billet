import { useId, useState } from "react";
import { cn } from "@/lib/cn";
import { formatNumber, formatPercent } from "@/lib/format";
import { useMeasure } from "@/lib/use-measure";
import { TexturePattern } from "./chart-kit";

export interface FlowStage {
  id: string;
  label: string;
  /** Units of work that entered this stage. */
  count: number;
}

export interface FlowRibbonProps extends Omit<React.HTMLAttributes<HTMLDivElement>, "children"> {
  /** In order. Each stage's count should be ≤ the previous one; the difference is drawn as scrap. */
  stages: FlowStage[];
  height?: number;
  /** Accessible summary. */
  label: string;
}

/**
 * Where work survives and where it falls out. A ribbon carries the surviving volume from stage to stage;
 * what is lost at each stage peels off downward as cross-hatched scrap, labelled with the count.
 */
export function FlowRibbon({ stages, height = 200, label, className, ...props }: FlowRibbonProps) {
  const [ref, width] = useMeasure(640);
  const id = useId();
  const [hover, setHover] = useState<number | null>(null);
  const m = { t: 30, b: 34, l: 4, r: 4 };
  const colW = 10;
  const ih = height - m.t - m.b;
  const max = Math.max(...stages.map((s) => s.count), 1);
  const n = stages.length;
  const x = (i: number) => m.l + (n === 1 ? 0 : (i / (n - 1)) * (width - m.l - m.r - colW));
  const hOf = (c: number) => (c / max) * ih;

  return (
    <div {...props} ref={ref} className={cn("relative w-full", className)} onPointerLeave={() => setHover(null)}>
      <svg width={width} height={height} role="img" aria-label={label} className="block">
        <defs>
          <TexturePattern id={`${id}s`} kind="cross" color="var(--color-fail)" gap={4} />
          <TexturePattern id={`${id}h`} kind="hatch" color="var(--color-series-1)" gap={5} />
        </defs>
        {stages.map((s, i) => {
          const next = stages[i + 1];
          if (!next) return null;
          const x1 = x(i) + colW, x2 = x(i + 1);
          const mid = (x1 + x2) / 2;
          const hPass = hOf(Math.min(next.count, s.count));
          const hAll = hOf(s.count);
          const lost = Math.max(0, s.count - next.count);
          const dim = hover !== null && hover !== i && hover !== i + 1;
          // scrap peels off the bottom of the column and drops to the floor
          const sx = x1 + Math.min(46, (x2 - x1) * 0.45);
          const floor = m.t + ih + 4;
          return (
            <g key={s.id} opacity={dim ? 0.35 : 1} style={{ transition: "opacity 150ms" }}>
              <path
                d={`M${x1} ${m.t}C${mid} ${m.t} ${mid} ${m.t} ${x2} ${m.t}L${x2} ${m.t + hPass}C${mid} ${m.t + hPass} ${mid} ${m.t + hPass} ${x1} ${m.t + hPass}Z`}
                fill="var(--color-series-1)"
                opacity="0.14"
              />
              <path d={`M${x1} ${m.t}L${x2} ${m.t}L${x2} ${m.t + hPass}L${x1} ${m.t + hPass}Z`} fill={`url(#${id}h)`} opacity="0.5" />
              {lost > 0 && (
                <g>
                  <path
                    d={`M${x1} ${m.t + hPass}C${sx} ${m.t + hPass} ${sx} ${m.t + hPass} ${sx} ${floor}L${Math.max(x1, sx - (hAll - hPass))} ${floor}C${Math.max(x1, sx - (hAll - hPass))} ${m.t + hAll} ${x1} ${m.t + hAll} ${x1} ${m.t + hAll}Z`}
                    fill={`url(#${id}s)`}
                    stroke="var(--color-fail)"
                    strokeWidth="1"
                  />
                  <text x={sx + 5} y={floor - 2} className="num fill-fail text-[10px]">−{formatNumber(lost)}</text>
                </g>
              )}
              <text x={mid} y={m.t - 8} textAnchor="middle" className="num fill-ink-2 text-[10px]">
                {formatPercent(s.count ? next.count / s.count : 0)}
              </text>
            </g>
          );
        })}
        {stages.map((s, i) => {
          const anchor = i === 0 ? "start" : i === n - 1 ? "end" : "middle";
          const tx = i === 0 ? x(i) : i === n - 1 ? x(i) + colW : x(i) + colW / 2;
          return (
            <g key={s.id} onPointerEnter={() => setHover(i)}>
              <rect x={x(i) - 24} y={0} width={colW + 48} height={height} fill="transparent" />
              <rect x={x(i)} y={m.t} width={colW} height={Math.max(2, hOf(s.count))} fill="var(--color-ink)" />
              <text x={tx} y={height - 16} textAnchor={anchor} className="label fill-ink text-[10px]">{s.label}</text>
              <text x={tx} y={height - 3} textAnchor={anchor} className="num fill-ink-3 text-[10px]">{formatNumber(s.count)}</text>
            </g>
          );
        })}
      </svg>
      <div className="sr-only"><table>
        <caption>{label}</caption>
        <tbody>{stages.map((s) => <tr key={s.id}><th>{s.label}</th><td>{s.count}</td></tr>)}</tbody>
      </table></div>
    </div>
  );
}
