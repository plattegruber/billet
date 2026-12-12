import { cn } from "@/lib/cn";
import { TONE_TEXT, type Tone } from "@/lib/status";

export interface MeterProps extends Omit<React.HTMLAttributes<HTMLDivElement>, "children"> {
  /** 0–1. */
  value: number;
  label?: React.ReactNode;
  /** Text shown at the right of the label row, e.g. "42 / 60". Defaults to a percentage. */
  valueLabel?: React.ReactNode;
  tone?: Tone;
  /** Work is in flight: the filled part gets a moving hatch. */
  active?: boolean;
  /** 0–1 position of a target/limit tick. */
  target?: number;
  size?: "sm" | "md";
}

/**
 * A level gauge for progress, budget and capacity. Solid = settled, moving hatch = still changing.
 */
export function Meter({ value, label, valueLabel, tone = "signal", active, target, size = "md", className, ...props }: MeterProps) {
  const v = Math.min(1, Math.max(0, value));
  return (
    <div {...props} className={cn("flex flex-col gap-1", className)}>
      {(label || valueLabel !== undefined) && (
        <div className="flex items-baseline justify-between gap-2">
          <span className="label text-ink-2">{label}</span>
          <span className="num text-xs text-ink-2">{valueLabel ?? `${Math.round(v * 100)}%`}</span>
        </div>
      )}
      <div
        role="meter"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(v * 100)}
        aria-label={typeof label === "string" ? label : undefined}
        className={cn("relative rounded-xs border border-ink bg-sunk", size === "sm" ? "h-2" : "h-3", TONE_TEXT[tone])}
      >
        <div className="absolute inset-y-0 left-0 bg-current transition-[width] duration-500 ease-snap" style={{ width: `${v * 100}%` }}>
          {active && <div className="tx-belt absolute inset-0 text-surface opacity-60" />}
          {/* leading edge */}
          {v > 0 && v < 1 && <div className="absolute inset-y-0 -right-px w-px bg-ink" />}
        </div>
        {target !== undefined && (
          <div aria-hidden className="absolute -inset-y-1 w-0.5 -translate-x-1/2 bg-ink" style={{ left: `${target * 100}%` }} />
        )}
      </div>
    </div>
  );
}
