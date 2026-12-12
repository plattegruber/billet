import { cn } from "@/lib/cn";
import { STATUS_META, TONE_TEXT, type Status } from "@/lib/status";

export interface StatusLampProps extends React.HTMLAttributes<HTMLSpanElement> {
  status: Status;
  /** Show the status name next to the lamp. Defaults to true; when false the name is still read by screen readers. */
  showLabel?: boolean;
  /** Override the visible text, e.g. "Running · 3m". */
  label?: React.ReactNode;
  size?: "sm" | "md";
}

/**
 * The status indicator. Every state has its own shape as well as its own colour,
 * and only `running` moves — if something on screen is pulsing, compute is being spent.
 */
export function StatusLamp({ status, showLabel = true, label, size = "md", className, ...props }: StatusLampProps) {
  const meta = STATUS_META[status];
  const px = size === "sm" ? 10 : 12;
  return (
    <span {...props} className={cn("inline-flex items-center gap-1.5", TONE_TEXT[meta.tone], className)}>
      <span className="relative inline-flex shrink-0" style={{ width: px, height: px }}>
        {meta.active && <span aria-hidden className="absolute inset-0 animate-lamp rounded-full bg-current" />}
        <svg viewBox="0 0 12 12" width={px} height={px} aria-hidden className="relative">
          <StatusGlyph status={status} />
        </svg>
      </span>
      {showLabel ? (
        <span className="label text-ink">{label ?? meta.label}</span>
      ) : (
        <span className="sr-only">{meta.label}</span>
      )}
    </span>
  );
}

/** The bare 12×12 glyph, for use inside your own SVG. Colour comes from `currentColor`. */
export function StatusGlyph({ status }: { status: Status }) {
  const s = { fill: "none", stroke: "currentColor", strokeWidth: 1.5 } as const;
  switch (status) {
    case "idle":
      return <circle cx="6" cy="6" r="4.25" {...s} />;
    case "queued":
      return <circle cx="6" cy="6" r="4.25" {...s} strokeDasharray="2 2.45" />;
    case "running":
      return <circle cx="6" cy="6" r="5" fill="currentColor" />;
    case "blocked":
      return <path d="M6 0.8 11.2 6 6 11.2 0.8 6Z" fill="currentColor" />;
    case "failed":
      return <path d="M2 2 10 10M10 2 2 10" {...s} strokeWidth={2} />;
    case "done":
      return (
        <>
          <rect x="0.75" y="0.75" width="10.5" height="10.5" rx="1" fill="currentColor" />
          <path d="M3.2 6.2 5.2 8.2 8.9 4" fill="none" stroke="var(--color-surface)" strokeWidth="1.6" />
        </>
      );
  }
}
