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
