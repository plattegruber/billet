import { cn } from "@/lib/cn";
import { TONE_TEXT, type Tone } from "@/lib/status";

export type Verdict = "pass" | "fail" | "rework" | "hold";

const VERDICT: Record<Verdict, { text: string; tone: Tone; tilt: string }> = {
  pass: { text: "Passed", tone: "ok", tilt: "-6deg" },
  fail: { text: "Rejected", tone: "fail", tilt: "5deg" },
  rework: { text: "Rework", tone: "warn", tilt: "-3deg" },
  hold: { text: "On hold", tone: "info", tilt: "4deg" },
};

export interface StampProps extends React.HTMLAttributes<HTMLSpanElement> {
  verdict: Verdict;
  /** Small line under the verdict: who/what made the call, e.g. "QA-2 · 14:02". */
  by?: string;
}

/**
 * The result of a quality gate, inked onto the work. It lands once, with weight, when it mounts —
 * give it a `key` tied to the decision so a new decision stamps again.
 */
export function Stamp({ verdict, by, className, style, ...props }: StampProps) {
  const v = VERDICT[verdict];
  return (
    <span
      {...props}
      className={cn(
        "inline-flex animate-stamp flex-col items-center rounded-sm border-2 border-current px-2.5 py-1 outline-1 outline-offset-2 outline-current",
        "mask-[radial-gradient(circle_at_30%_40%,#000_55%,rgba(0,0,0,.72)_100%)]",
        TONE_TEXT[v.tone],
        className,
      )}
      style={{ "--bl-stamp-tilt": v.tilt, ...style } as React.CSSProperties}
    >
      <span className="font-label text-base leading-5 font-bold tracking-[0.14em] uppercase">{v.text}</span>
      {by && <span className="num text-[10px] leading-3 opacity-80">{by}</span>}
    </span>
  );
}
