import { cn } from "../cn";
import { STATUS_META, TONE_TEXT, type Status } from "../status";
import { h, type VNode } from "../vnode";
import { statusGlyph } from "./status-lamp";

export interface CalloutProps {
  /** Sets the glyph, the edge colour and how urgently it is announced: `failed` and `blocked` are alerts. */
  status: Status;
  title: string;
  detail?: string;
  /** `false` writes no `role`: for a callout inside a region whose changes are announced elsewhere. Default true. */
  live?: boolean;
  class?: string;
}

/** Exceptions get a border in their tone; healthy states keep the hairline. */
const CALLOUT_BORDER: Partial<Record<Status, string>> = { failed: "border-fail", blocked: "border-warn" };

/** Classes for the parts of a Callout. The shell uses them to add an `actions` slot after the text. */
export const CALLOUT = {
  root: (status: Status, className?: string) =>
    cn(
      "relative flex items-start gap-2.5 rounded-sm border bg-surface py-2.5 pr-3 pl-3.5",
      CALLOUT_BORDER[status] ?? "border-line",
      className,
    ),
  bar: "absolute inset-y-0 left-0 w-1 bg-current",
  glyph: "mt-1 size-3 shrink-0",
  body: "min-w-0 flex-1",
  title: "text-sm leading-5 font-medium text-ink",
  detail: "text-xs leading-5 text-ink-2",
  actions: "flex shrink-0 flex-wrap items-center gap-2 self-center",
};

/** How a callout is announced: something that needs the reader now is an `alert`, anything else a `status`. */
export function calloutRole(status: Status): "alert" | "status" {
  return status === "failed" || status === "blocked" ? "alert" : "status";
}

/**
 * The drawing shared by an inline callout and a toast: an edge bar in the status tone, the status glyph, then the
 * title (with the status name for screen readers, so colour is not the only signal) and the detail.
 */
export function calloutHead({ status, title, detail }: Omit<CalloutProps, "class" | "live">): VNode[] {
  const meta = STATUS_META[status];
  const tone = TONE_TEXT[meta.tone === "neutral" ? "info" : meta.tone];
  return [
    h("span", { "aria-hidden": "true", class: cn(CALLOUT.bar, tone) }),
    h("svg", { viewBox: "0 0 12 12", "aria-hidden": "true", class: cn(CALLOUT.glyph, tone) }, statusGlyph(status)),
    h(
      "div",
      { class: CALLOUT.body },
      h(
        "div",
        { "data-part": "title", class: CALLOUT.title },
        h("span", { class: "sr-only" }, `${meta.label}: `),
        title,
      ),
      detail && h("div", { key: "detail", "data-part": "detail", class: CALLOUT.detail }, detail),
    ),
  ];
}

/** A message that stays in the page: what happened, in the status vocabulary. For one that floats and leaves, use a toast. */
export function callout({ class: className, live = true, ...props }: CalloutProps): VNode {
  return h(
    "div",
    { role: live ? calloutRole(props.status) : undefined, class: CALLOUT.root(props.status, className) },
    calloutHead(props),
  );
}
