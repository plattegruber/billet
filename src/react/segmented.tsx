import { type ComponentProps } from "react";
import { SEGMENTED, type SegmentedOptions } from "../core/ui/segmented";
import { type ReactProps } from "./view";

export type SegmentedProps = ReactProps<SegmentedOptions> &
  Omit<ComponentProps<"fieldset">, "name" | "onChange" | "children"> & {
    /** Called with the value of the cell the reader chose. */
    onChange?: (value: string) => void;
  };
/**
 * A segmented control: one choice from two to five short options, as joined cells. Native radios underneath, so
 * the arrow keys and the form value are the browser's own. Pass `value` to control it.
 */
export function Segmented({
  label,
  name,
  options,
  value,
  defaultValue,
  onChange,
  size,
  className,
  ...props
}: SegmentedProps) {
  return (
    <fieldset {...props} className={SEGMENTED.root(className)}>
      <legend className={SEGMENTED.legend}>{label}</legend>
      {options.map((o) => (
        <label key={o.value} data-part="item" className={SEGMENTED.item(size)}>
          <input
            type="radio"
            name={name}
            value={o.value}
            disabled={o.disabled}
            {...(value !== undefined ? { checked: value === o.value } : { defaultChecked: defaultValue === o.value })}
            onChange={() => onChange?.(o.value)}
            className={SEGMENTED.input}
          />
          {o.label}
        </label>
      ))}
    </fieldset>
  );
}
