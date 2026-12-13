import { type ComponentProps } from "react";
import { textareaClass, type TextareaOptions } from "../core/ui/field";
import { type ReactProps } from "./view";

export type TextareaProps = ReactProps<TextareaOptions> & ComponentProps<"textarea">;
/** A native `<textarea>`. With `autosize` it starts one line tall and grows with its text. */
export function Textarea({ invalid, autosize, rows, className, ...props }: TextareaProps) {
  return (
    <textarea
      {...props}
      // one row is where an autosize text area starts; a `rows` passed on as `undefined` must not undo that
      rows={rows ?? (autosize ? 1 : undefined)}
      aria-invalid={invalid ? true : props["aria-invalid"]}
      className={textareaClass({ invalid, autosize, class: className })}
    />
  );
}
