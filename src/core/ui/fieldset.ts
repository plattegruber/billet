import { cn } from "../cn";
import { FIELD } from "./field";

export type FieldsetOrientation = "vertical" | "horizontal";

export interface FieldsetOptions {
  /** The group's name, in its `<legend>`. */
  label: string;
  /** Helper text under the group. It describes the group (`aria-describedby`). */
  hint?: string;
  /** Validation message; replaces the hint and is announced. */
  error?: string;
  /** Shows the required mark after the label. It does not make any control inside required. */
  required?: boolean;
  /** Disables every control inside, natively. */
  disabled?: boolean;
  /** `vertical` (default) stacks the controls; `horizontal` puts them in a row that wraps. */
  orientation?: FieldsetOrientation;
  class?: string;
}

const FIELDSET_BODY: Record<FieldsetOrientation, string> = {
  vertical: "flex min-w-0 flex-col gap-2",
  horizontal: "flex min-w-0 flex-wrap items-start gap-x-4 gap-y-2",
};

/**
 * Classes for a labelled set of controls on a native `<fieldset>`: radios, checkboxes, option cards. It looks like
 * a Field (same label, hint and error) because it is the same idea for more than one control.
 */
export const FIELDSET = {
  root: (className?: string) => cn("min-w-0", className),
  legend: cn(FIELD.label, "mb-1.5 p-0"),
  body: (orientation: FieldsetOrientation = "vertical") => FIELDSET_BODY[orientation],
  hint: cn(FIELD.hint, "mt-1.5"),
  error: cn(FIELD.error, "mt-1.5"),
};
