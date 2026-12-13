import { type ComponentProps, type ReactNode } from "react";
import { INPUT_GROUP, type InputGroupOptions } from "../core/ui/input-group";
import { type ReactProps } from "./view";

export type InputGroupProps = ReactProps<InputGroupOptions> &
  ComponentProps<"div"> & {
    /** Shown before the control: an icon, a prefix. */
    start?: ReactNode;
    /** Shown after the control: a unit, a `Kbd`, a button. */
    end?: ReactNode;
  };
/**
 * One frame around a bare control and what is attached to it. The child is your own `<input>` or `<textarea>`
 * carrying `inputGroupControlClass()` from the core, so every native attribute and the `ref` stay yours:
 *
 *     <InputGroup start={<Icon name="search" />} end={<Kbd>/</Kbd>}>
 *       <input className={inputGroupControlClass()} type="search" aria-label="Search runs" />
 *     </InputGroup>
 *
 * For a composer pass `inputGroupControlClass({ multiline: true })` to a `<textarea rows={1}>` and add
 * `className="items-end"` so the button stays on the last line.
 */
export function InputGroup({ start, end, invalid, size, className, children, ...props }: InputGroupProps) {
  return (
    <div {...props} className={INPUT_GROUP.root({ invalid, size, class: className })}>
      {start != null && (
        <span data-part="addon" className={INPUT_GROUP.addon}>
          {start}
        </span>
      )}
      {children}
      {end != null && (
        <span data-part="addon" className={INPUT_GROUP.addon}>
          {end}
        </span>
      )}
    </div>
  );
}
