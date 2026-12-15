import { cn } from "../cn";
import { safeHref } from "./markdown";
import { showMarks } from "./marks";
import { LINK_CLASS } from "./prose";

export interface ExternalLinkOptions {
  /** Where it goes. Checked with `safeHref`: a target it refuses is shown as plain text, not as a link. */
  href: string;
  /** The app's own link schemes to keep as links (`["tower"]` keeps `tower://run/42`), passed to `safeHref`. */
  schemes?: readonly string[];
  class?: string;
}

/** Classes for a text link that leaves the page, the `external` icon after its text. */
export const EXTERNAL_LINK = {
  root: (className?: string) => cn(LINK_CLASS, "relative inline-flex max-w-full items-baseline gap-1", className),
  text: "min-w-0 wrap-anywhere",
  icon: "shrink-0 self-center text-ink-3",
  /** The hint for screen readers. */
  hint: "sr-only",
  /** A target `safeHref` refused: the text, and nothing to press. */
  refused: (className?: string) => cn("text-ink-2 wrap-anywhere", className),
};

export interface ExternalLinkParts {
  /** The target to put on the `<a>`, or null when it must not be a link. */
  href: string | null;
  /** What the link says when it has no text of its own: the address, its reordering marks written out. */
  text: string;
  /** Said after the text to screen readers, for the icon: where it opens. */
  hint: string;
}

/**
 * What an external link is made of. `handled` is true when the app opens it itself (`onOpen`): it then opens
 * outside the page, not in a tab of this browser.
 */
export function externalLinkParts({ href, schemes }: ExternalLinkOptions, handled = false): ExternalLinkParts {
  return {
    href: safeHref(href, schemes ?? []),
    text: showMarks(String(href)),
    hint: handled ? "(opens outside this page)" : "(opens in a new tab)",
  };
}

/**
 * Whether a click on a link is an ordinary one (the main button, no modifier key, not already cancelled): the one
 * an `onOpen` handler takes over. Any other (a new-tab or new-window click, a download) stays the browser's.
 */
export function isPlainClick(e: {
  button: number;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
  defaultPrevented: boolean;
}): boolean {
  return e.button === 0 && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey && !e.defaultPrevented;
}
