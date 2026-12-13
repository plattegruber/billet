/**
 * A tiny framework-free description of markup. Core functions return VNodes; each shell (React, Svelte, …)
 * has a ~30-line renderer for them, and `toHtml` turns them into a string for servers or plain pages.
 */
export type StyleMap = Record<string, string | number | undefined>;

export interface VNode {
  tag: string;
  /** Real DOM/SVG attribute names (`class`, `stroke-width`, `aria-label`). */
  attrs: Record<string, string | number>;
  /** CSS properties in kebab-case, including custom properties. */
  style?: StyleMap;
  /** Stable identity among siblings, so renderers keep elements (and their running animations) alive. */
  key?: string;
  children: VChild[];
}
export type VChild = VNode | string;

type AttrValue = string | number | boolean | null | undefined | StyleMap;
export type VInput = VChild | number | null | undefined | false | VInput[];

/** Create a VNode. Falsy attributes and children are dropped; `style` is an object; `key` is lifted out. */
export function h(tag: string, attrs?: Record<string, AttrValue> | null, ...children: VInput[]): VNode {
  const node: VNode = { tag, attrs: {}, children: [] };
  for (const [k, v] of Object.entries(attrs ?? {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === "key") node.key = String(v);
    else if (k === "style") node.style = v as StyleMap;
    else node.attrs[k] = v === true ? "" : (v as string | number);
  }
  const push = (c: VInput) => {
    if (Array.isArray(c)) c.forEach(push);
    else if (c !== null && c !== undefined && c !== false) node.children.push(typeof c === "number" ? String(c) : c);
  };
  children.forEach(push);
  return node;
}

/** `{ width: "4px", "--x": 1 }` → `"width:4px;--x:1"` */
export function styleToString(style: StyleMap | undefined) {
  if (!style) return "";
  return Object.entries(style)
    .filter(([, v]) => v !== undefined)
    .map(([k, v]) => `${k}:${v}`)
    .join(";");
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Elements that never have content: HTML has no closing tag for them (`<br></br>` would read as two breaks). */
const VOID = new Set([
  "area",
  "base",
  "br",
  "col",
  "embed",
  "hr",
  "img",
  "input",
  "link",
  "meta",
  "source",
  "track",
  "wbr",
]);

/** Serialise a VNode to an HTML/SVG string. */
export function toHtml(node: VChild): string {
  if (typeof node === "string") return esc(node);
  let attrs = "";
  for (const [k, v] of Object.entries(node.attrs)) attrs += ` ${k}="${esc(String(v))}"`;
  if (node.tag === "svg" && !("xmlns" in node.attrs)) attrs += ` xmlns="http://www.w3.org/2000/svg"`;
  const style = styleToString(node.style);
  if (style) attrs += ` style="${esc(style)}"`;
  if (VOID.has(node.tag)) return `<${node.tag}${attrs}>`;
  return `<${node.tag}${attrs}>${node.children.map(toHtml).join("")}</${node.tag}>`;
}
