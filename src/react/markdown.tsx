import { markdown, type MarkdownProps as CoreMarkdownProps } from "../core/ui/markdown";
import { render, type ReactProps } from "./view";

export type MarkdownProps = ReactProps<CoreMarkdownProps>;
export const Markdown = ({ className, ...p }: MarkdownProps) => render(markdown({ ...p, class: className }));
