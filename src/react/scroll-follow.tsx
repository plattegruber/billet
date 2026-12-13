import { useCallback, useEffect, useRef, type ComponentProps } from "react";
import { attachFollow, followClass, type FollowOptions } from "../core/ui/follow";

export interface ScrollFollowProps extends FollowOptions, ComponentProps<"div"> {
  /** Names the region for assistive technology. */
  label?: string;
}
/**
 * A scroll container that stays at its end while the reader is there: a transcript, a feed. Give it a height, or
 * put it in an `AppFrame` with `scroll={false}`. Pass the element (`ref`) to `scrollToEnd` to bring the reader back.
 */
export function ScrollFollow({ label, onPinnedChange, threshold, className, ref, ...props }: ScrollFollowProps) {
  const el = useRef<HTMLDivElement | null>(null);
  const handler = useRef(onPinnedChange);
  handler.current = onPinnedChange;
  useEffect(
    () => attachFollow(el.current!, { threshold, onPinnedChange: (pinned) => handler.current?.(pinned) }),
    [threshold],
  );
  const setRef = useCallback(
    (node: HTMLDivElement | null) => {
      el.current = node;
      if (typeof ref === "function") return ref(node);
      if (ref) ref.current = node;
    },
    [ref],
  );
  return (
    <div
      role={label ? "region" : undefined}
      aria-label={label}
      tabIndex={0}
      {...props}
      ref={setRef}
      className={followClass(className)}
    />
  );
}
