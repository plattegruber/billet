import { useEffect, useRef } from "react";
import {
  isPinnedToBottom,
  logStreamClass,
  logStreamLines,
  type LogStreamProps as CoreLogStreamProps,
} from "../core/ui/log-stream";
import { render, type ReactProps } from "./view";

export type LogStreamProps = ReactProps<CoreLogStreamProps>;
export function LogStream({ lines, live, className }: LogStreamProps) {
  const ref = useRef<HTMLDivElement>(null);
  const pinned = useRef(true);
  useEffect(() => {
    const el = ref.current;
    if (el && pinned.current) el.scrollTop = el.scrollHeight;
  }, [lines]);
  return (
    <div
      ref={ref}
      role="log"
      aria-live="polite"
      tabIndex={0}
      className={logStreamClass(className)}
      onScroll={(e) => (pinned.current = isPinnedToBottom(e.currentTarget))}
    >
      {render(logStreamLines({ lines, live }))}
    </div>
  );
}
