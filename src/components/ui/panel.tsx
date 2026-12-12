import { cn } from "@/lib/cn";

export interface PanelProps extends Omit<React.HTMLAttributes<HTMLElement>, "title"> {
  /** Short uppercase heading. */
  title?: React.ReactNode;
  /** Drawing-sheet style reference shown before the title, e.g. "A-02". */
  code?: string;
  /** Right-aligned header slot for buttons, badges or a status lamp. */
  actions?: React.ReactNode;
  /** Remove body padding (for tables, logs and full-bleed charts). */
  flush?: boolean;
  /** Adds paper grain to the surface. */
  grain?: boolean;
}

/**
 * The container for everything. A hairline sheet with registration ticks in the corners —
 * panels are drawn, not floated: no blur shadows.
 */
export function Panel({ title, code, actions, flush, grain, className, children, ...props }: PanelProps) {
  return (
    <section {...props} className={cn("relative min-w-0 rounded-sm border border-line bg-surface", grain && "tx-grain", className)}>
      <CornerTicks />
      {(title || actions) && (
        <header className="relative z-1 flex min-h-10 items-center gap-2 border-b border-line px-3.5 py-2">
          {code && <span className="num text-[11px] text-ink-3">{code}</span>}
          <h3 className="label text-ink">{title}</h3>
          <div className="ml-auto flex items-center gap-2">{actions}</div>
        </header>
      )}
      <div className={cn("relative z-1", !flush && "p-3.5")}>{children}</div>
    </section>
  );
}

function CornerTicks() {
  const tick = "pointer-events-none absolute size-2 border-ink";
  return (
    <>
      <span aria-hidden className={cn(tick, "-top-px -left-px border-t border-l")} />
      <span aria-hidden className={cn(tick, "-top-px -right-px border-t border-r")} />
      <span aria-hidden className={cn(tick, "-bottom-px -left-px border-b border-l")} />
      <span aria-hidden className={cn(tick, "-right-px -bottom-px border-r border-b")} />
    </>
  );
}
