import { cn } from "../cn";
import { h, type VNode } from "../vnode";

/** Classes for the blinking block at the end of output that is still being produced. Hide it from assistive technology. */
export const CURSOR_CLASS = "ml-0.5 inline-block h-3 w-1.5 animate-blink bg-signal align-[-2px]";

export interface CursorProps {
  class?: string;
}

/** The cursor that follows streaming text. Motion means compute: draw it only while output is arriving. */
export function cursor({ class: className }: CursorProps = {}): VNode {
  return h("span", { key: "cursor", "aria-hidden": "true", "data-part": "cursor", class: cn(CURSOR_CLASS, className) });
}
