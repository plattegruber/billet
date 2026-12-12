import { useId, useState } from "react";
import { cn } from "@/lib/cn";
import { formatDuration } from "@/lib/format";
import { STATUS_META, TONE_VAR, type Status } from "@/lib/status";
import { useMeasure } from "@/lib/use-measure";
import { ChartTip, TexturePattern } from "./chart-kit";

export interface Run {
  id: string;
  status: Extract<Status, "done" | "failed" | "blocked" | "running">;
  /** Seconds. */
  duration: number;
  /** Shown in the tooltip, e.g. a branch or work-order id. */
  label?: string;
}

export interface RunTapeProps extends Omit<React.HTMLAttributes<HTMLDivElement>, "children"> {
  /** Oldest first. The tape shows as many of the most recent runs as fit. */
  runs: Run[];
  height?: number;
  /** Accessible summary. */
  label: string;
}

/**
 * Recent runs as a punched tape: one bar per run, height = duration.
 * Passing runs are quiet ink so that failures (cross-hatched) and rework (hatched) are what you see.
 */
export function RunTape({ runs, height = 72, label, className, ...props }: RunTapeProps) {
  const [ref, width] = useMeasure();
  const id = useId();
  const [hover, setHover] = useState<number | null>(null);
  const bw = 7, gap = 2, holes = 10;
  const fit = Math.max(1, Math.floor((width + gap) / (bw + gap)));
  const shown = runs.slice(-fit);
  const max = Math.max(...shown.map((r) => r.duration), 1);
  const ih = height - holes;
  const x0 = width - shown.length * (bw + gap) + gap;
  const failed = shown.filter((r) => r.status === "failed").length;
  const h = hover !== null ? shown[hover] : null;

  return (
    <div {...props} ref={ref} className={cn("relative w-full", className)} onPointerLeave={() => setHover(null)}>
      <svg width={width} height={height} role="img" aria-label={`${label}: ${shown.length} runs, ${failed} failed`} className="block">
        <defs>
          <TexturePattern id={`${id}f`} kind="cross" color="var(--color-fail)" gap={3.5} />
          <TexturePattern id={`${id}b`} kind="hatch" color="var(--color-warn)" gap={3.5} />
        </defs>
        <line x1="0" x2={width} y1={height - 0.5} y2={height - 0.5} stroke="var(--color-ink)" />
        {shown.map((run, i) => {
          const bh = Math.max(3, (run.duration / max) * (ih - 4));
          const x = x0 + i * (bw + gap), y = height - bh;
          const color = TONE_VAR[STATUS_META[run.status].tone];
          return (
            <g key={run.id} onPointerEnter={() => setHover(i)}>
              <rect x={x - gap / 2} y={0} width={bw + gap} height={height} fill="transparent" />
              {/* sprocket hole: filled when the run passed */}
              <circle cx={x + bw / 2} cy={4} r="2" fill={run.status === "done" ? "var(--color-ink-3)" : "none"} stroke="var(--color-ink-3)" strokeWidth="1" />
              <g className="animate-grow" style={{ transformBox: "fill-box", transformOrigin: "bottom", animationDelay: `${Math.min(i * 12, 500)}ms` }}>
                {run.status === "done" && <rect x={x} y={y} width={bw} height={bh} fill="var(--color-ink)" opacity={hover === null || hover === i ? 0.82 : 0.4} />}
                {run.status === "failed" && <rect x={x + 0.5} y={y + 0.5} width={bw - 1} height={bh - 0.5} fill={`url(#${id}f)`} stroke={color} />}
                {run.status === "blocked" && <rect x={x + 0.5} y={y + 0.5} width={bw - 1} height={bh - 0.5} fill={`url(#${id}b)`} stroke={color} />}
                {run.status === "running" && <rect x={x} y={y} width={bw} height={bh} fill={color} className="animate-blink" />}
              </g>
            </g>
          );
        })}
      </svg>
      {h && hover !== null && (
        <ChartTip x={x0 + hover * (bw + gap) + bw / 2} y={-4} flip={hover > shown.length / 2}>
          <span className="font-semibold">{h.label ?? h.id}</span> · {STATUS_META[h.status].label} · {formatDuration(h.duration)}
        </ChartTip>
      )}
    </div>
  );
}
