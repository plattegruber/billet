import { cn } from "@/lib/cn";
import { STATUS_META, type Status } from "@/lib/status";
import { Meter } from "./meter";
import { StatusLamp } from "./status-lamp";

export interface AgentCardProps extends React.HTMLAttributes<HTMLElement> {
  /** Unique name; also seeds the identity plate. */
  name: string;
  /** What this worker does: "Implementer", "Reviewer", "claude-sonnet". */
  role?: string;
  status: Status;
  /** What it is doing right now, in one line. */
  task?: string;
  /** 0–1 progress on the current task. Omit when unknown. */
  progress?: number;
  /** Up to ~3 small facts for the footer: tokens, cost, elapsed. */
  meta?: { label: string; value: string }[];
}

/** One worker (an agent, a runner, a human) and what it is doing. */
export function AgentCard({ name, role, status, task, progress, meta, className, ...props }: AgentCardProps) {
  const s = STATUS_META[status];
  return (
    <article
      {...props}
      className={cn(
        "group relative flex flex-col gap-3 rounded-sm border bg-surface p-3 transition-[border-color,box-shadow,transform] duration-150 ease-snap",
        "hover:-translate-x-px hover:-translate-y-px hover:border-ink hover:shadow-plate",
        status === "failed" ? "border-fail" : status === "blocked" ? "border-warn" : "border-line",
        className,
      )}
    >
      <header className="flex items-center gap-2.5">
        <IdentityPlate seed={name} active={s.active} />
        <div className="min-w-0 flex-1">
          <div className="num truncate text-sm leading-5 font-medium text-ink">{name}</div>
          {role && <div className="label truncate text-ink-3">{role}</div>}
        </div>
        <StatusLamp status={status} />
      </header>
      <p className={cn("num line-clamp-2 min-h-8 text-xs leading-4", task ? "text-ink-2" : "text-ink-3")}>
        {task ?? "No task assigned"}
        {s.active && <span aria-hidden className="ml-0.5 inline-block h-3 w-1.5 animate-blink bg-signal align-[-2px]" />}
      </p>
      {progress !== undefined && <Meter size="sm" value={progress} tone={s.tone === "neutral" ? "info" : s.tone} active={s.active} aria-label={`${name} progress`} />}
      {meta && meta.length > 0 && (
        <dl className="flex gap-4 border-t border-line pt-2">
          {meta.map((m) => (
            <div key={m.label} className="min-w-0">
              <dt className="label text-ink-3">{m.label}</dt>
              <dd className="num truncate text-xs text-ink">{m.value}</dd>
            </div>
          ))}
        </dl>
      )}
    </article>
  );
}

/** A 4×4 punched plate derived from the name: workers are recognisable without avatars. */
function IdentityPlate({ seed, active }: { seed: string; active: boolean }) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  const cells = Array.from({ length: 8 }, (_, i) => ((h >>> i) & 1) === 1);
  return (
    <svg viewBox="0 0 16 16" aria-hidden className={cn("size-8 shrink-0 rounded-xs border border-ink bg-paper p-0.5", active ? "text-signal" : "text-ink")}>
      {cells.map((on, i) => {
        if (!on) return null;
        const x = i % 2, y = Math.floor(i / 2);
        // mirrored left/right so every plate is symmetric
        return (
          <g key={i} fill="currentColor">
            <rect x={x * 4} y={y * 4} width="3.4" height="3.4" />
            <rect x={(3 - x) * 4} y={y * 4} width="3.4" height="3.4" />
          </g>
        );
      })}
    </svg>
  );
}
