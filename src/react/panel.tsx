import { type HTMLAttributes, type ReactNode } from "react";
import { PANEL } from "../core/ui/panel";

export interface PanelProps extends Omit<HTMLAttributes<HTMLElement>, "title"> {
  /** Short uppercase heading. */
  title?: ReactNode;
  /** Drawing-sheet style reference shown before the title, e.g. "A-02". */
  code?: string;
  /** Right-aligned header slot for buttons, badges or a status lamp. */
  actions?: ReactNode;
  /** Remove body padding (for tables, logs and full-bleed charts). */
  flush?: boolean;
  /** Adds paper grain to the surface. */
  grain?: boolean;
}
export function Panel({ title, code, actions, flush, grain, className, children, ...props }: PanelProps) {
  return (
    <section {...props} className={PANEL.root(grain, className)}>
      {PANEL.ticks.map((c) => <span key={c} aria-hidden className={c} />)}
      {(title || actions) && (
        <header className={PANEL.header}>
          {code && <span className={PANEL.code}>{code}</span>}
          <h3 className={PANEL.title}>{title}</h3>
          <div className={PANEL.actions}>{actions}</div>
        </header>
      )}
      <div className={PANEL.body(flush)}>{children}</div>
    </section>
  );
}
