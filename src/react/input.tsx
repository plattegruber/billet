import { type ComponentProps } from "react";
import { inputClass, type InputOptions } from "../core/ui/field";
import { type ReactProps } from "./view";

export type InputProps = ReactProps<InputOptions> & Omit<ComponentProps<"input">, "size">;
export function Input({ invalid, size, className, ...props }: InputProps) {
  return (
    <input
      {...props}
      aria-invalid={invalid ? true : props["aria-invalid"]}
      className={inputClass({ invalid, size, class: className })}
    />
  );
}

export { Textarea, type TextareaProps } from "./textarea";
