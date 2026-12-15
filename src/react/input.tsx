import { useId, type ComponentProps } from "react";
import {
  inputClass,
  suggestionList,
  suggestionsId,
  type InputOptions,
  type InputSuggestOptions,
} from "../core/ui/field";
import { render, type ReactProps } from "./view";

export type InputProps = ReactProps<InputOptions> & InputSuggestOptions & Omit<ComponentProps<"input">, "size">;
export function Input({ invalid, size, suggestions, className, ...props }: InputProps) {
  const list = suggestionsId(useId());
  const suggest = suggestions !== undefined && suggestions.length > 0;
  return (
    <>
      <input
        {...props}
        list={suggest ? list : props.list}
        aria-invalid={invalid ? true : props["aria-invalid"]}
        className={inputClass({ invalid, size, class: className })}
      />
      {suggest && render(suggestionList(list, suggestions))}
    </>
  );
}

export { Textarea, type TextareaProps } from "./textarea";
