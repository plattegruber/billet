import { cn } from "../cn";
import { isPinnedToBottom } from "./log-stream";

export interface FollowOptions {
  /** Called when the reader leaves the end (false) or comes back to it (true). Not called for the initial state. */
  onPinnedChange?: (pinned: boolean) => void;
  /** How many pixels from the end still count as "at the end". Default 24, at least 1. Read at every check, so it may be a getter. */
  threshold?: number;
}

/** The slack `isPinnedToBottom` allows; a different `threshold` shifts the measurement by the difference. */
const PIN_SLACK = 24;
/** Controllers by element, so `scrollToEnd` can tell a follower that the reader asked to come back. */
const followers = new WeakMap<Element, () => void>();

/** Classes for a scroll container that follows its end (`attachFollow`): focusable, so the keyboard can scroll it. */
export const followClass = (className?: string) =>
  cn("min-h-0 overflow-y-auto outline-none focus-visible:focus-ring focus-visible:-outline-offset-2", className);

/**
 * Scroll a container to its end. `smooth` glides there, unless the reader asked for reduced motion.
 * A container that `attachFollow` looks after is pinned again at once, so it keeps following while it glides.
 */
export function scrollToEnd(el: HTMLElement, { smooth }: { smooth?: boolean } = {}) {
  const calm = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (smooth && !calm && typeof el.scrollTo === "function") el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  else el.scrollTop = el.scrollHeight;
  followers.get(el)?.();
}

/**
 * Keep a scroll container at its end while the reader is at the end: a transcript or a log that follows new output.
 * It starts pinned and scrolled to the end, and follows new children, text that grows inside an existing child and
 * late layout changes (an image loading). A reader who scrolls up is left alone until they return to the end, the
 * content shrinks back to where they are, or `scrollToEnd` is called. Returns a cleanup function.
 */
export function attachFollow(el: HTMLElement, options: FollowOptions = {}) {
  let pinned = true;
  let lastTop = 0;
  const setPinned = (next: boolean) => {
    if (next === pinned) return;
    pinned = next;
    options.onPinnedChange?.(next);
  };
  // Below 1 px nothing would count as the end: scroll positions are fractional on a zoomed or dense display.
  const atEnd = () =>
    isPinnedToBottom({
      scrollHeight: el.scrollHeight,
      scrollTop: el.scrollTop + Math.max(1, options.threshold ?? PIN_SLACK) - PIN_SLACK,
      clientHeight: el.clientHeight,
    });
  const toEnd = () => {
    el.scrollTop = el.scrollHeight;
    lastTop = el.scrollTop;
  };
  // Only a move away from the end unpins: content that grew, or a glide towards the end, leaves the reader
  // short of the end for a moment without them having asked to stop.
  const scroll = () => {
    const top = el.scrollTop;
    if (atEnd()) setPinned(true);
    else if (top < lastTop) setPinned(false);
    lastTop = top;
  };
  const pin = () => {
    lastTop = el.scrollTop;
    setPinned(true);
  };
  // A change can also bring the end back to a reader who had left it (the transcript was cleared, a message
  // collapsed) without moving them, so no scroll event says so. A hidden container has no end to be at.
  const follow = () => {
    if (pinned) toEnd();
    else if (el.clientHeight > 0 && atEnd()) pin();
  };

  // Size changes that are not DOM changes (an image arriving, a disclosure opening, the container itself resizing).
  const sizes = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(follow);
  sizes?.observe(el);
  for (const child of el.children) sizes?.observe(child);
  const changes = new MutationObserver((records) => {
    for (const r of records) {
      if (r.type !== "childList" || r.target !== el) continue;
      for (const n of r.addedNodes) if (n instanceof Element) sizes?.observe(n);
      for (const n of r.removedNodes) if (n instanceof Element) sizes?.unobserve(n);
    }
    follow();
  });
  changes.observe(el, { childList: true, characterData: true, subtree: true });

  el.addEventListener("scroll", scroll, { passive: true });
  followers.set(el, pin);
  toEnd();
  return () => {
    el.removeEventListener("scroll", scroll);
    changes.disconnect();
    sizes?.disconnect();
    if (followers.get(el) === pin) followers.delete(el);
  };
}
