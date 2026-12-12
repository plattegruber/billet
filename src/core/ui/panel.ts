import { cn } from "../cn";

/** Classes for the parts of a Panel: a hairline sheet with registration ticks in the corners. */
export const PANEL = {
  root: (grain?: boolean, className?: string) =>
    cn("relative min-w-0 rounded-sm border border-line bg-surface", grain && "tx-grain", className),
  header: "relative z-1 flex min-h-10 items-center gap-2 border-b border-line px-3.5 py-2",
  code: "num text-[11px] text-ink-3",
  title: "label text-ink",
  actions: "ml-auto flex items-center gap-2",
  body: (flush?: boolean) => cn("relative z-1", !flush && "p-3.5"),
  ticks: [
    "pointer-events-none absolute size-2 border-ink -top-px -left-px border-t border-l",
    "pointer-events-none absolute size-2 border-ink -top-px -right-px border-t border-r",
    "pointer-events-none absolute size-2 border-ink -bottom-px -left-px border-b border-l",
    "pointer-events-none absolute size-2 border-ink -right-px -bottom-px border-r border-b",
  ],
};
