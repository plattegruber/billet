import { cn } from "../cn";

export interface InputOptions {
  /** Marks the control as failing validation: fail-tone border, and `aria-invalid` in the shells. */
  invalid?: boolean;
  size?: "sm" | "md";
  class?: string;
}

const CONTROL =
  "w-full rounded-sm border bg-surface text-ink outline-none transition-[border-color] duration-150 placeholder:text-ink-3 hover:border-ink-3 focus-visible:border-ink focus-visible:focus-ring disabled:cursor-not-allowed disabled:opacity-45";

/** Classes for a native `<input>`. */
export function inputClass({ invalid, size = "md", class: className }: InputOptions = {}) {
  return cn(
    CONTROL,
    size === "sm" ? "h-7 px-2 text-xs" : "h-9 px-2.5 text-sm",
    invalid ? "border-fail" : "border-line",
    className,
  );
}

/** Classes for a native `<textarea>`. */
export function textareaClass({ invalid, class: className }: InputOptions = {}) {
  return cn(CONTROL, "min-h-20 px-2.5 py-2 text-sm leading-5", invalid ? "border-fail" : "border-line", className);
}

/** Classes for a native `<select>`: wrap it in `root` and put the `chevron` after it. */
export const SELECT = {
  root: (className?: string) => cn("relative inline-flex w-full", className),
  select: (o: InputOptions = {}) => inputClass({ ...o, class: cn("cursor-default appearance-none pr-8", o.class) }),
  chevron: "pointer-events-none absolute top-1/2 right-2.5 size-3 -translate-y-1/2 text-ink-2",
  /** Path for the chevron, in a 12×12 viewBox. */
  chevronPath: "M2.5 4.5 6 8l3.5-3.5",
};

/** Classes for a checkbox built on `<label><input type="checkbox">`. The mark is a drawn tick, not a colour change alone. */
export const CHECKBOX = {
  root: (className?: string) =>
    cn("group inline-flex cursor-default items-center gap-2 text-sm text-ink has-disabled:opacity-45", className),
  input: "peer sr-only",
  box: "flex size-4 shrink-0 items-center justify-center rounded-xs border border-ink bg-surface text-surface transition-colors duration-150 peer-checked:bg-ink peer-focus-visible:focus-ring",
  /** Path for the tick, in a 12×12 viewBox. */
  markPath: "M2.5 6.2 5 8.7 9.5 3.6",
};

/** Classes for a labelled form row: label, control, then a hint or an error. */
export const FIELD = {
  root: (className?: string) => cn("flex min-w-0 flex-col gap-1.5", className),
  label: "label text-ink-2",
  hint: "text-xs leading-4 text-ink-3",
  error: "flex items-center gap-1.5 text-xs leading-4 text-fail",
};
