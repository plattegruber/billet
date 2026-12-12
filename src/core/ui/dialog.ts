import { cn } from "../cn";

/** Classes for a modal built on the native `<dialog>` element (focus trap, Escape and inertness come with it). */
export const DIALOG = {
  root: (className?: string) =>
    cn(
      "m-auto w-[min(32rem,calc(100vw-2rem))] max-w-none rounded-sm border border-ink bg-surface p-0 text-ink shadow-plate backdrop:bg-ink/45 open:animate-enter",
      className,
    ),
  header: "flex min-h-11 items-center gap-2 border-b border-line px-4 py-2",
  title: "label text-ink",
  close: "ml-auto",
  body: "p-4 text-sm leading-6 text-ink-2",
  footer: "flex justify-end gap-2 border-t border-line px-4 py-3",
};

/** True when a click on the dialog element landed on its backdrop, not its content. */
export function isBackdropClick(e: {
  target: EventTarget | null;
  currentTarget: EventTarget | null;
  clientX: number;
  clientY: number;
}) {
  if (e.target !== e.currentTarget || !(e.currentTarget instanceof Element)) return false;
  const r = e.currentTarget.getBoundingClientRect();
  return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
}
