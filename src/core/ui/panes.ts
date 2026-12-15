import { cn } from "../cn";
import { type StyleMap } from "../vnode";

export interface PanesOptions {
  /**
   * Column widths once the panes sit side by side, as a CSS grid track list: `"20rem minmax(0,1fr) 24rem"`. Left
   * out, the panes share the width equally. Tracks wider than the panes' box scroll sideways; nothing is cut off.
   */
  columns?: string;
  class?: string;
}

export interface PaneOptions {
  /** The pane scrolls on its own. Default true; false when its child brings its own scroller (a `ScrollFollow`) and should fill the pane. */
  scroll?: boolean;
  class?: string;
}

/**
 * Classes for regions side by side that each scroll on their own (chat, canvas, queue), inside a parent that gives
 * them a height: an `AppFrame` with `scroll={false}`, a `Panel` with `fill`, a box with a height. The root is a size
 * container; the panes sit side by side once it is `@3xl` (48rem) wide. Narrower (a phone, a small window), they
 * stack in order with a rule between them and the whole set scrolls as one, so nothing is trapped off-screen.
 * The `minmax(0,1fr)` rows and `min-h-0` / `min-w-0` on every level are here so no app writes them again.
 */
export const PANES = {
  /** The outer box: a size container, the scroller while the panes are stacked or wider than it. */
  root: (className?: string) =>
    cn("@container relative h-full min-h-0 min-w-0 overflow-auto overscroll-contain", className),
  /** The grid inside: one column while stacked, the `columns` tracks (or equal ones) side by side. */
  grid: (columns?: string) =>
    cn(
      "grid min-h-full grid-cols-[minmax(0,1fr)] @3xl:h-full @3xl:min-h-0 @3xl:grid-rows-[minmax(0,1fr)]",
      columns === undefined ? "@3xl:grid-flow-col @3xl:auto-cols-[minmax(0,1fr)]" : "@3xl:grid-cols-[var(--panes)]",
    ),
  /** The custom property the grid reads its tracks from, for the root's `style`. */
  style: (columns?: string): StyleMap => (columns === undefined ? {} : { "--panes": columns }),
  /** One region: a hairline before every pane but the first (above it while stacked, beside it side by side). */
  pane: ({ scroll = true, class: className }: PaneOptions = {}) =>
    cn(
      "relative min-w-0 border-line @max-3xl:not-first:border-t @3xl:min-h-0 @3xl:not-first:border-l",
      scroll
        ? "relative outline-none focus-visible:focus-ring focus-visible:-outline-offset-2 @3xl:overflow-y-auto"
        : "@3xl:grid @3xl:grid-cols-[minmax(0,1fr)] @3xl:grid-rows-[minmax(0,1fr)]",
      className,
    ),
};
