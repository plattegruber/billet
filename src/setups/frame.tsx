import { useEffect, useState, type ReactNode } from "react";
import { cn } from "@/core";
import { Badge, StatusLamp, Switch } from "@/react";
import type { Status } from "@/core";

export interface SetupMeta {
  id: string;
  code: string;
  title: string;
  /** Who set it up this way, in one line. */
  who: string;
  /** Why it is set up like this, in two or three sentences. */
  why: string;
  /** The setup as facts: device, hours, agents, merge policy, budget. */
  facts: { label: string; value: string }[];
  /** A few words a card shows: phone, keyboard, … */
  tags: string[];
  /** Starts in the dark theme. */
  dark?: boolean;
}

/** Follows the reader's theme choice for the whole page; a setup may start in its own. */
export function useTheme(start?: boolean) {
  const [dark, setDark] = useState(() => start ?? window.matchMedia("(prefers-color-scheme: dark)").matches);
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
  }, [dark]);
  return [dark, setDark] as const;
}

/** The strip over every setup: the way back, the setup's name, the foreman's state and the theme. */
export function SetupBar({
  meta,
  status,
  statusLabel,
  dark,
  setDark,
  children,
  className,
}: {
  meta: SetupMeta;
  status: Status;
  statusLabel?: string;
  dark: boolean;
  setDark: (v: boolean) => void;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex min-h-12 w-full items-center gap-3", className)}>
      <a href="#" className="label shrink-0 text-ink-2 underline-offset-4 hover:underline">
        ← Setups
      </a>
      <span aria-hidden className="h-5 border-l border-line" />
      <span className="num shrink-0 text-xs text-ink-3">{meta.code}</span>
      <h1 className="label truncate text-sm font-bold tracking-[0.12em]">{meta.title}</h1>
      <StatusLamp status={status} label={statusLabel} size="sm" className="shrink-0" />
      <div className="ml-auto flex items-center gap-3">
        {children}
        <Switch checked={dark} onChange={setDark}>
          <span className="label">Night</span>
        </Switch>
      </div>
    </div>
  );
}

/** The card that explains a setup: who runs it this way, and how it is configured. */
export function SetupNote({ meta, className }: { meta: SetupMeta; className?: string }) {
  return (
    <div className={cn("flex flex-col gap-3", className)}>
      <p className="text-sm leading-6 text-ink">
        <span className="font-semibold">{meta.who}</span> {meta.why}
      </p>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
        {meta.facts.map((f) => (
          <div key={f.label} className="contents">
            <dt className="label pt-0.5 text-ink-3">{f.label}</dt>
            <dd className="text-ink-2">{f.value}</dd>
          </div>
        ))}
      </dl>
      <div className="flex flex-wrap gap-1.5">
        {meta.tags.map((t) => (
          <Badge key={t}>{t}</Badge>
        ))}
      </div>
    </div>
  );
}

/** The foreman's state for the lamp: writing, waiting on the reader, or listening. */
export function foremanStatus(busy: boolean, waiting: number): { status: Status; label: string } {
  if (waiting) return { status: "blocked", label: waiting === 1 ? "Needs you" : `${waiting} questions` };
  if (busy) return { status: "running", label: "Working" };
  return { status: "idle", label: "Listening" };
}
