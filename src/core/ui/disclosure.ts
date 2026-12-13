import { cn } from "../cn";

/**
 * Classes for a section that opens and closes, on native `<details>` and `<summary>` (the browser provides the
 * keyboard, the state and find-in-page). Put the `chevron` (the `chevron-right` icon) first inside the summary.
 */
export const DISCLOSURE = {
  root: (className?: string) => cn("min-w-0", className),
  /** The row you press: the focus target. Hides the browser's own marker. */
  summary:
    "flex cursor-default list-none items-center gap-2 rounded-xs py-1 text-sm leading-5 text-ink outline-none select-none focus-visible:focus-ring [&::-webkit-details-marker]:hidden",
  /** Points right when closed and turns down when its own `<details>` is open. */
  chevron: "text-ink-2 transition-transform duration-150 ease-snap [details[open]>summary>&]:rotate-90",
  label: "min-w-0 flex-1",
  /** Indented to line up with the summary text. */
  body: "pt-1.5 pb-1 pl-5",
};

export interface DisclosureOptions {
  /** Whether it is open. Pass it with `onToggle` to control it; leave it out and the element keeps its own state. */
  open?: boolean;
  /** Open at first, then left to the reader. Ignored when `open` is set. */
  defaultOpen?: boolean;
  class?: string;
}

/** What keeps its own press when it sits inside a summary: the browser gives the click to it, not to the row. */
const OWN_PRESS = "a[href], button, input, select, textarea, label";

/**
 * Whether a click that reached a `<summary>` is a press on the row itself. It is not when it landed on a control
 * placed inside the summary (a link, a button), or when a handler has already cancelled it. A shell that answers
 * the press itself, instead of leaving it to the browser, asks this first.
 */
export function isSummaryPress(e: {
  target: EventTarget | null;
  currentTarget: EventTarget | null;
  defaultPrevented: boolean;
}): boolean {
  const summary = e.currentTarget;
  if (e.defaultPrevented || !(summary instanceof Element) || !(e.target instanceof Element)) return false;
  if (!summary.contains(e.target)) return false;
  const control = e.target.closest(OWN_PRESS);
  return !control || control === summary || !summary.contains(control);
}
