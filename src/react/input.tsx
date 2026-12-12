import { type InputHTMLAttributes, type TextareaHTMLAttributes } from "react";
import { inputClass, textareaClass, type InputOptions } from "../core/ui/field";
import { type ReactProps } from "./view";

export type InputProps = ReactProps<InputOptions> & Omit<InputHTMLAttributes<HTMLInputElement>, "size">;
export function Input({ invalid, size, className, ...props }: InputProps) {
  return (
    <input {...props} aria-invalid={invalid || undefined} className={inputClass({ invalid, size, class: className })} />
  );
}

export type TextareaProps = ReactProps<Omit<InputOptions, "size">> & TextareaHTMLAttributes<HTMLTextAreaElement>;
export function Textarea({ invalid, className, ...props }: TextareaProps) {
  return (
    <textarea {...props} aria-invalid={invalid || undefined} className={textareaClass({ invalid, class: className })} />
  );
}
