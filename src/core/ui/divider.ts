import { cn } from "../cn";

export interface DividerOptions {
  class?: string;
}

/** Classes for a plain hairline rule on a native `<hr>`. */
export function dividerClass({ class: className }: DividerOptions = {}) {
  return cn("h-px w-full shrink-0 border-0 bg-line", className);
}

/** Classes for a rule with a caption in the middle ("Today", "Earlier"): an element with `role="separator"`. */
export const DIVIDER = {
  root: (className?: string) =>
    cn(
      "flex w-full items-center gap-3 before:h-px before:flex-1 before:bg-line after:h-px after:flex-1 after:bg-line",
      className,
    ),
  label: "label shrink-0 text-ink-3",
};
