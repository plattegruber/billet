import { cn } from "../cn";
import { h, type VNode } from "../vnode";

export interface KeyValueItem {
  label: string;
  /** Already formatted. */
  value: string;
  /** Sets the value in the tabular mono face: numbers, ids, paths. */
  numeric?: boolean;
}

export interface KeyValuesProps {
  items: KeyValueItem[];
  /** `rows` (default) = one pair per line, value at the right; `inline` = pairs side by side, label above value. */
  layout?: "rows" | "inline";
  class?: string;
}

/** A list of facts as a native `<dl>`: run metadata, tool arguments, a spec sheet. */
export function keyValues({ items, layout = "rows", class: className }: KeyValuesProps): VNode {
  const inline = layout === "inline";
  return h(
    "dl",
    { class: cn(inline ? "flex flex-wrap gap-x-4 gap-y-2" : "flex flex-col", className) },
    items.map((item, i) =>
      h(
        "div",
        {
          key: `${i}:${item.label}`,
          class: inline
            ? "min-w-0"
            : "flex items-baseline justify-between gap-4 border-b border-line py-1.5 last:border-b-0",
        },
        h("dt", { "data-part": "label", class: "label shrink-0 text-ink-3" }, item.label),
        h(
          "dd",
          {
            "data-part": "value",
            class: cn(
              "min-w-0 text-ink",
              inline ? "truncate text-xs" : "text-right text-sm break-words",
              item.numeric && (inline ? "num" : "num text-[13px]"),
              // after the sizes: a font size merged in later would drop the line height, and rows would differ
              !inline && "leading-5",
            ),
          },
          item.value,
        ),
      ),
    ),
  );
}
