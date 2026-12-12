import { cn } from "@/lib/cn";
import { NumberTicker } from "./number-ticker";

export interface StatProps extends React.HTMLAttributes<HTMLDivElement> {
  label: string;
  /** Formatted value. Digits animate when it changes. */
  value: string;
  unit?: string;
  /** Signed change vs the comparison period, as a ratio: 0.12 = +12%. */
  delta?: number;
  /** Set when a *decrease* is the good direction (cycle time, cost, failures). */
  lowerIsBetter?: boolean;
  /** Slot under the value, typically a <Sparkline />. */
  children?: React.ReactNode;
}

/** A headline number with its label, unit and direction of travel. */
export function Stat({ label, value, unit, delta, lowerIsBetter, className, children, ...props }: StatProps) {
  const good = delta === undefined || delta === 0 ? null : delta > 0 !== !!lowerIsBetter;
  return (
    <div {...props} className={cn("flex min-w-0 flex-col gap-1", className)}>
      <div className="label text-ink-3">{label}</div>
      <div className="flex items-baseline gap-1.5">
        <NumberTicker value={value} className="text-3xl leading-9 font-medium text-ink" />
        {unit && <span className="label text-ink-3">{unit}</span>}
        {delta !== undefined && (
          <span className={cn("num ml-auto inline-flex items-center gap-0.5 text-xs", good === null ? "text-ink-3" : good ? "text-ok" : "text-fail")}>
            <svg viewBox="0 0 8 8" className={cn("size-2 transition-transform duration-300 ease-settle", delta < 0 && "rotate-180")} aria-hidden>
              {delta === 0 ? <path d="M0 4h8" stroke="currentColor" strokeWidth="1.5" /> : <path d="M4 0.5 8 7.5H0Z" fill="currentColor" />}
            </svg>
            {Math.abs(delta * 100).toFixed(1)}%
            <span className="sr-only">{delta > 0 ? "increase" : delta < 0 ? "decrease" : "no change"}</span>
          </span>
        )}
      </div>
      {children}
    </div>
  );
}
