import { cn } from "@/lib/cn";

/** SVG texture fills for charts. Render inside <defs>; reference with fill={`url(#${id})`}. */
export function TexturePattern({ id, kind, color, gap = 5 }: { id: string; kind: "hatch" | "cross" | "dots"; color: string; gap?: number }) {
  if (kind === "dots") {
    return (
      <pattern id={id} width={gap} height={gap} patternUnits="userSpaceOnUse">
        <circle cx={gap / 2} cy={gap / 2} r="0.8" fill={color} />
      </pattern>
    );
  }
  return (
    <pattern id={id} width={gap} height={gap} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
      <line x1="0" y1="0" x2="0" y2={gap} stroke={color} strokeWidth="1.2" />
      {kind === "cross" && <line x1="0" y1="0" x2={gap} y2="0" stroke={color} strokeWidth="1.2" />}
    </pattern>
  );
}

export interface ChartTipProps {
  /** Position in px relative to the chart's (position: relative) wrapper. */
  x: number;
  y: number;
  /** Flip to the left of the anchor when near the right edge. */
  flip?: boolean;
  children: React.ReactNode;
}

/** The hover readout shared by all charts. Purely visual; charts also expose their data to assistive tech. */
export function ChartTip({ x, y, flip, children }: ChartTipProps) {
  return (
    <div
      aria-hidden
      className={cn(
        "num pointer-events-none absolute z-10 rounded-xs bg-ink px-1.5 py-1 text-[11px] leading-4 whitespace-nowrap text-paper",
        flip ? "-translate-x-[calc(100%+8px)]" : "translate-x-2",
      )}
      style={{ left: x, top: y }}
    >
      {children}
    </div>
  );
}

/** Evenly spaced, round tick values from 0 to a `niceMax` bound. */
export function niceTicks(top: number) {
  const n = top / 10 ** Math.floor(Math.log10(top));
  const steps = Math.abs(n - 2) < 1e-9 || Math.abs(n - 4) < 1e-9 ? 4 : 5;
  return Array.from({ length: steps + 1 }, (_, i) => +((top * i) / steps).toPrecision(6));
}

/** Round a max value up to a clean axis bound: 87 → 100, 412 → 500, 0.34 → 0.4. */
export function niceMax(max: number) {
  if (max <= 0) return 1;
  const pow = 10 ** Math.floor(Math.log10(max));
  const n = max / pow;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 4 ? 4 : n <= 5 ? 5 : 10) * pow;
}
