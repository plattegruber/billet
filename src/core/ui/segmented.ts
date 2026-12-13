import { cn } from "../cn";

export interface SegmentedOption {
  /** What the form submits and `onChange` reports. */
  value: string;
  label: string;
  disabled?: boolean;
}

export interface SegmentedOptions {
  /** Names the group for screen readers; it is not shown. */
  label: string;
  /** The form field name the cells share. */
  name: string;
  options: SegmentedOption[];
  /** The chosen value. Leave it out and the control keeps its own state, starting from `defaultValue`. */
  value?: string;
  defaultValue?: string;
  size?: "sm" | "md";
  /** Disables every cell, natively. */
  disabled?: boolean;
  class?: string;
}

/**
 * Classes for a segmented control: native radios in a `<fieldset>`, drawn as joined hairline cells. The chosen
 * cell is inverted, ink with surface text, so the whole cell changes shape and colour is not the only signal.
 * A forced-colours mode repaints every cell alike, so there the chosen one is underlined.
 */
export const SEGMENTED = {
  root: (className?: string) => cn("inline-flex", className),
  /** One cell: a `<label>` around its radio. Neighbours share a hairline; a cell never shrinks under its text. */
  item: (size: "sm" | "md" = "md") =>
    cn(
      "label relative -ml-px inline-flex shrink-0 cursor-default items-center justify-center border border-line bg-surface whitespace-nowrap text-ink-2 transition-colors duration-150 select-none",
      "first-of-type:ml-0 first-of-type:rounded-l-sm last-of-type:rounded-r-sm has-enabled:not-has-checked:hover:text-ink",
      "has-checked:z-10 has-checked:border-ink has-checked:bg-ink has-checked:text-surface has-focus-visible:z-20 has-focus-visible:focus-ring has-disabled:opacity-45",
      "forced-colors:has-checked:underline forced-colors:has-checked:underline-offset-4",
      size === "sm" ? "h-7 px-2.5" : "h-9 px-3",
    ),
  input: "sr-only",
  legend: "sr-only",
};
