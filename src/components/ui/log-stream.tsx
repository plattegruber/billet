import { useEffect, useRef } from "react";
import { cn } from "@/lib/cn";
import type { Tone } from "@/lib/status";
import { TONE_TEXT } from "@/lib/status";

export interface LogLine {
  id: string | number;
  /** Preformatted timestamp, e.g. "14:02:11". */
  time?: string;
  level?: "info" | "ok" | "warn" | "fail" | "tool";
  /** Who emitted it: agent or station name. */
  source?: string;
  text: string;
}

export interface LogStreamProps extends React.HTMLAttributes<HTMLDivElement> {
  lines: LogLine[];
  /** Still receiving output: shows a cursor on the last line. */
  live?: boolean;
}

const LEVEL: Record<NonNullable<LogLine["level"]>, { mark: string; tone: Tone }> = {
  info: { mark: "·", tone: "neutral" },
  ok: { mark: "✓", tone: "ok" },
  warn: { mark: "!", tone: "warn" },
  fail: { mark: "✕", tone: "fail" },
  tool: { mark: "›", tone: "info" },
};

/**
 * A tailing log. It follows new output only while you are at the bottom —
 * scroll up to read and it stops chasing; scroll back down and it resumes.
 * Give it a height (e.g. `className="h-56"`).
 */
export function LogStream({ lines, live, className, ...props }: LogStreamProps) {
  const ref = useRef<HTMLDivElement>(null);
  const pinned = useRef(true);

  useEffect(() => {
    const el = ref.current;
    if (el && pinned.current) el.scrollTop = el.scrollHeight;
  }, [lines]);

  return (
    <div
      {...props}
      ref={ref}
      role="log"
      aria-live="polite"
      tabIndex={0}
      onScroll={(e) => {
        const el = e.currentTarget;
        pinned.current = el.scrollHeight - el.scrollTop - el.clientHeight < 24;
      }}
      className={cn("num overflow-y-auto bg-sunk px-3 py-2 text-xs leading-5 text-ink-2 outline-none focus-visible:focus-ring", className)}
    >
      {lines.map((line, i) => {
        const lv = LEVEL[line.level ?? "info"];
        return (
          <div key={line.id} className="flex animate-enter gap-2">
            {line.time && <span className="shrink-0 text-ink-3">{line.time}</span>}
            <span className={cn("w-2 shrink-0 text-center font-semibold", TONE_TEXT[lv.tone])}>{lv.mark}</span>
            {line.source && <span className="shrink-0 text-ink">{line.source}</span>}
            <span className={cn("min-w-0 break-words", line.level === "fail" && "text-fail", line.level === "tool" && "text-ink")}>
              {line.text}
              {live && i === lines.length - 1 && <span aria-hidden className="ml-1 inline-block h-3 w-1.5 animate-blink bg-signal align-[-2px]" />}
            </span>
          </div>
        );
      })}
    </div>
  );
}
