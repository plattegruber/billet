import { createElement, type CSSProperties, type ReactNode } from "react";
import type { StyleMap, VChild } from "../core/vnode";

const RENAME: Record<string, string> = { class: "className", for: "htmlFor", tabindex: "tabIndex" };
// The core writes a true boolean attribute as "" (as HTML does); React wants `true` for these.
const BOOLEAN = new Set([
  "disabled",
  "hidden",
  "checked",
  "selected",
  "open",
  "readonly",
  "required",
  "multiple",
  "inert",
]);
const camel = (s: string) => s.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase());

function toStyle(style: StyleMap): CSSProperties {
  const out: Record<string, string | number> = {};
  for (const [k, v] of Object.entries(style)) if (v !== undefined) out[k.startsWith("--") ? k : camel(k)] = v;
  return out as CSSProperties;
}

/** Turn a core VNode (or a list of them) into React elements. */
export function render(node: VChild | VChild[], index = 0): ReactNode {
  if (Array.isArray(node)) return node.map((n, i) => render(n, i));
  if (typeof node === "string") return node;
  // Explicit and positional keys get different prefixes, so a caller's key "1" can never meet sibling number 1.
  const props: Record<string, unknown> = { key: node.key !== undefined ? `k:${node.key}` : `i:${index}` };
  for (const [k, v] of Object.entries(node.attrs)) {
    props[RENAME[k] ?? (k.startsWith("aria-") || k.startsWith("data-") ? k : camel(k))] =
      v === "" && BOOLEAN.has(k) ? true : v;
  }
  if (node.style) props.style = toStyle(node.style);
  return createElement(node.tag, props, ...node.children.map((c, i) => render(c, i)));
}

/** With `className` in place of the core's `class`, as React expects. */
export type ReactProps<P> = Omit<P, "class"> & { className?: string };
