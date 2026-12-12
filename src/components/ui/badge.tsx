import { cn } from "@/lib/cn";
import { TONE_TEXT, type Tone } from "@/lib/status";

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  tone?: Tone;
  /** `outline` for metadata, `solid` for counts that need attention, `hatch` for provisional values. */
  variant?: "outline" | "solid" | "hatch";
}

/** A small tag for metadata: branch names, model ids, counts, labels. */
export function Badge({ tone = "neutral", variant = "outline", className, children, ...props }: BadgeProps) {
  return (
    <span
      {...props}
      className={cn(
        "label inline-flex h-5 items-center rounded-xs border border-current whitespace-nowrap",
        TONE_TEXT[tone],
        variant === "solid" && "bg-current",
        variant === "hatch" && "tx-hatch",
        className,
      )}
    >
      <span className={cn("inline-flex items-center gap-1 px-1.5", variant === "solid" ? "text-surface" : "text-ink")}>{children}</span>
    </span>
  );
}
