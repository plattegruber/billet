import { useId } from "react";
import { cn } from "@/lib/cn";
import { TONE_VAR, type Tone } from "@/lib/status";
import { NumberTicker } from "@/components/ui/number-ticker";
import { TexturePattern } from "./chart-kit";

export interface YieldGaugeProps extends Omit<React.HTMLAttributes<HTMLDivElement>, "children"> {
  /** 0–1: share of work that passed. */
  value: number;
  /** 0–1: where the needle should be. Below target the arc turns to the warn tone. */
  target?: number;
  label: string;
  /** Text under the number, e.g. "412 of 441 merged". */
  caption?: string;
  size?: number;
}

/**
 * First-pass yield as a dial. The good share is a solid arc; the lost share is cross-hatched scrap,
 * so the size of the problem is drawn, not just implied by absence.
 */
export function YieldGauge({ value, target, label, caption, size = 220, className, ...props }: YieldGaugeProps) {
  const id = useId();
  const v = Math.min(1, Math.max(0, value));
  const r = 80, cx = 100, cy = 96, sw = 14;
  const len = Math.PI * r;
  const tone: Tone = target !== undefined && v < target ? (v < target - 0.1 ? "fail" : "warn") : "ok";
  const arc = `M${cx - r} ${cy}A${r} ${r} 0 0 1 ${cx + r} ${cy}`;
  const pt = (t: number, rad: number) => {
    const a = Math.PI * (1 - t);
    return [cx + Math.cos(a) * rad, cy - Math.sin(a) * rad] as const;
  };
  return (
    <div {...props} className={cn("relative inline-flex flex-col items-center", className)} style={{ width: size }}>
      <svg viewBox="-16 -8 232 122" width={size} role="img" aria-label={`${label}: ${Math.round(v * 100)}%${target !== undefined ? `, target ${Math.round(target * 100)}%` : ""}`}>
        <defs><TexturePattern id={id} kind="cross" color="var(--color-ink-3)" gap={4} /></defs>
        {/* scrap: the whole track, hatched */}
        <path d={arc} fill="none" stroke="var(--color-sunk)" strokeWidth={sw} />
        <path d={arc} fill="none" stroke={`url(#${id})`} strokeWidth={sw} />
        {/* yield */}
        <path
          d={arc}
          fill="none"
          stroke={TONE_VAR[tone]}
          strokeWidth={sw}
          strokeDasharray={`${len} ${len}`}
          strokeDashoffset={len * (1 - v)}
          style={{ transition: "stroke-dashoffset 700ms var(--ease-snap), stroke 300ms" }}
        />
        <path d={`M${cx - r - sw / 2} ${cy}A${r + sw / 2} ${r + sw / 2} 0 0 1 ${cx + r + sw / 2} ${cy}`} fill="none" stroke="var(--color-ink)" strokeWidth="1" />
        {Array.from({ length: 11 }, (_, i) => {
          const [x1, y1] = pt(i / 10, r - sw / 2 - 3);
          const [x2, y2] = pt(i / 10, r - sw / 2 - (i % 5 === 0 ? 9 : 6));
          return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke="var(--color-ink-3)" strokeWidth="1" />;
        })}
        {target !== undefined && (() => {
          const [x1, y1] = pt(target, r - sw / 2 - 1);
          const [x2, y2] = pt(target, r + sw / 2 + 6);
          const [tx, ty] = pt(target, r + sw / 2 + 12);
          return (
            <g>
              <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="var(--color-ink)" strokeWidth="2" />
              <text x={tx} y={ty} textAnchor={target > 0.5 ? "start" : "end"} className="label fill-ink-2 text-[9px]">{Math.round(target * 100)}</text>
            </g>
          );
        })()}
      </svg>
      <div className="absolute inset-x-0 flex flex-col items-center" style={{ top: size * 0.21 }}>
        <span className="label text-ink-3">{label}</span>
        <span className="flex items-baseline">
          <NumberTicker value={(v * 100).toFixed(1)} className="text-3xl leading-9 font-medium text-ink" />
          <span className="num text-sm text-ink-3">%</span>
        </span>
      </div>
      {caption && <span className="num -mt-1 text-[11px] text-ink-3">{caption}</span>}
    </div>
  );
}
