import { cn } from "../cn";
import { h, type VNode } from "../vnode";

export interface EmptyStateProps {
  /** What is missing, in a few words: "No runs yet". */
  title: string;
  /** One sentence on why, or what to do next. */
  detail?: string;
  class?: string;
}

/**
 * Classes for the parts of an EmptyState: a dotted field (dots = waiting / capacity) with the text on chips of the
 * ground colour so it stays readable. Standing on a well, pass `bg-sunk`: the chips follow.
 */
export const EMPTY_STATE = {
  root: (className?: string) =>
    cn(
      "tx-dots flex min-w-0 flex-col items-center justify-center gap-1.5 rounded-sm bg-surface px-4 py-8 text-center text-ink-3",
      className,
    ),
  title: "label bg-inherit px-1.5 text-ink-2",
  detail: "max-w-[60ch] bg-inherit px-1.5 text-xs leading-5 text-ink-3",
  actions: "mt-1.5 flex flex-wrap items-center justify-center gap-2",
};

/** The title and detail of an empty state. The shell appends an `actions` slot after them. */
export function emptyStateHead({ title, detail }: Omit<EmptyStateProps, "class">): VNode[] {
  return [
    h("div", { "data-part": "title", class: EMPTY_STATE.title }, title),
    detail && h("div", { key: "detail", "data-part": "detail", class: EMPTY_STATE.detail }, detail),
  ].filter((n): n is VNode => !!n);
}

/** What a region shows when it has nothing to show yet. Static: waiting is not work, so nothing moves. */
export function emptyState({ class: className, ...props }: EmptyStateProps): VNode {
  return h("div", { class: EMPTY_STATE.root(className) }, emptyStateHead(props));
}
