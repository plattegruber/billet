import { type ReactNode } from "react";
import { FIELD } from "../core/ui/field";

export interface FieldProps {
  label: string;
  /** Helper text under the control. */
  hint?: string;
  /** Validation message; replaces the hint and is announced. Also set `invalid` on the control. */
  error?: string;
  className?: string;
  /** One control. The label wraps it, so no `id` wiring is needed. */
  children: ReactNode;
}
export function Field({ label, hint, error, className, children }: FieldProps) {
  return (
    <label className={FIELD.root(className)}>
      <span data-part="label" className={FIELD.label}>
        {label}
      </span>
      {children}
      {error ? (
        <span role="alert" data-part="error" className={FIELD.error}>
          {error}
        </span>
      ) : (
        hint && (
          <span data-part="hint" className={FIELD.hint}>
            {hint}
          </span>
        )
      )}
    </label>
  );
}
