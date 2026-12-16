import { cloneElement, useCallback, useRef, type ReactElement, type RefCallback } from "react";
import { attachLinks, type LinkHandlers } from "../core/ui/external-link";
import { markdown, type MarkdownProps as CoreMarkdownProps } from "../core/ui/markdown";
import { render, type ReactProps } from "./view";

/** With `onOpen`, the app opens the text's links itself (`attachLinks`): no click handler at the document is needed. */
export type MarkdownProps = ReactProps<CoreMarkdownProps> & LinkHandlers;
export function Markdown({ className, onOpen, ...p }: MarkdownProps) {
  // the controller reads the handler when a link is clicked, so it is attached once per element
  const on = useRef<LinkHandlers>({}).current;
  on.onOpen = onOpen;
  const attach = useCallback<RefCallback<Element>>((el) => (el ? attachLinks(el, on) : undefined), [on]);
  return cloneElement(render(markdown({ ...p, class: className })) as ReactElement<{ ref?: RefCallback<Element> }>, {
    ref: attach,
  });
}
