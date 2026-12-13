import { type ReactNode } from "react";

/** One numbered section of the docs page: a ruled heading with a lede, then its panels. */
export function Section({
  id,
  code,
  title,
  lede,
  children,
}: {
  id: string;
  code: string;
  title: string;
  lede: string;
  children: ReactNode;
}) {
  return (
    <section id={id} className="flex scroll-mt-16 flex-col gap-5">
      <div className="flex flex-col gap-2 border-t-2 border-ink pt-3 md:flex-row md:items-baseline md:gap-6">
        <h2 className="flex items-baseline gap-3 text-2xl font-medium tracking-tight">
          <span className="num text-sm text-signal-ink">{code}</span>
          {title}
        </h2>
        <p className="max-w-2xl text-sm leading-6 text-ink-2">{lede}</p>
      </div>
      {children}
    </section>
  );
}

/** A quiet caption over one sample inside a panel. */
export function Caption({ children }: { children: ReactNode }) {
  return <span className="label text-ink-3">{children}</span>;
}
