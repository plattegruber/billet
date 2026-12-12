import { cn } from "@/lib/cn";
import { STATUS_META, TONE_TEXT, type Status } from "@/lib/status";
import { StatusGlyph } from "./status-lamp";

export interface PipelineStage {
  id: string;
  label: string;
  status: Status;
  /** Secondary line: duration, count, agent name. */
  detail?: string;
}

export interface PipelineProps extends React.HTMLAttributes<HTMLOListElement> {
  stages: PipelineStage[];
  size?: "sm" | "md";
}

/**
 * The stations a unit of work passes through, left to right.
 * The link *into* a running stage flows; links behind finished stages are solid; the rest are dotted.
 */
export function Pipeline({ stages, size = "md", className, ...props }: PipelineProps) {
  return (
    <ol {...props} className={cn("flex w-full items-start", className)}>
      {stages.map((stage, i) => {
        const meta = STATUS_META[stage.status];
        const prev = stages[i - 1];
        return (
          <li key={stage.id} className={cn("flex min-w-0 items-start", i > 0 && "flex-1")} aria-current={meta.active ? "step" : undefined}>
            {i > 0 && (
              <Link
                state={meta.active ? "flowing" : prev?.status === "done" && stage.status !== "idle" && stage.status !== "queued" ? "solid" : "pending"}
                size={size}
              />
            )}
            <div className="flex min-w-0 flex-col items-start gap-1.5">
              <span
                className={cn(
                  "relative inline-flex items-center justify-center rounded-xs border bg-surface transition-colors duration-200",
                  size === "sm" ? "size-6" : "size-8",
                  stage.status === "idle" ? "border-line" : "border-current",
                  TONE_TEXT[meta.tone],
                )}
              >
                {meta.active && <span aria-hidden className="absolute -inset-1 animate-lamp rounded-xs border border-current" />}
                <svg viewBox="0 0 12 12" className={size === "sm" ? "size-2.5" : "size-3"} aria-hidden>
                  <StatusGlyph status={stage.status} />
                </svg>
              </span>
              <span className="flex min-w-0 flex-col pr-2">
                <span className={cn("label truncate", stage.status === "idle" ? "text-ink-3" : "text-ink")}>{stage.label}</span>
                {size === "md" && <span className="num truncate text-[11px] text-ink-3">{stage.detail ?? meta.label}</span>}
                <span className="sr-only">{meta.label}</span>
              </span>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

function Link({ state, size }: { state: "solid" | "flowing" | "pending"; size: "sm" | "md" }) {
  return (
    <span aria-hidden className={cn("mx-1.5 flex min-w-4 flex-1 items-center", size === "sm" ? "h-6" : "h-8")}>
      {state === "solid" && <span className="h-px w-full bg-ink" />}
      {state === "pending" && <span className="h-px w-full bg-[linear-gradient(90deg,var(--color-ink-3)_0_2px,transparent_2px_6px)] bg-size-[6px_1px]" />}
      {state === "flowing" && (
        <span
          className="h-0.5 w-full animate-belt bg-[linear-gradient(90deg,var(--color-signal)_0_6px,transparent_6px_12px)] bg-size-[12px_2px]"
          style={{ "--bl-belt-shift": "12px" } as React.CSSProperties}
        />
      )}
    </span>
  );
}
