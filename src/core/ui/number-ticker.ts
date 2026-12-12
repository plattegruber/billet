import { cn } from "../cn";
import { h, type VNode } from "../vnode";

const DIGITS = ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"];

export interface NumberTickerProps {
  /** The already-formatted value, e.g. "1,284" or "93.4%". Digits roll; other characters stay put. */
  value: string;
  class?: string;
}

/** A mechanical counter: each digit is a wheel that rolls to its new position when the value changes. */
export function numberTicker({ value, class: className }: NumberTickerProps): VNode {
  const chars = value.split("");
  return h(
    "span",
    { class: cn("num inline-flex whitespace-pre", className) },
    h("span", { class: "sr-only" }, value),
    h(
      "span",
      { "aria-hidden": "true", class: "inline-flex" },
      chars.map((ch, i) => {
        // Keyed from the right so "99" → "100" keeps the low digits' wheels mounted.
        const key = `${chars.length - i}`;
        const digit = DIGITS.indexOf(ch);
        if (digit === -1) return h("span", { key: `${key}c` }, ch);
        return h(
          "span",
          { key, class: "inline-block h-[1lh] overflow-hidden" },
          h(
            "span",
            {
              class: "flex flex-col transition-transform duration-500 ease-snap",
              style: { transform: `translateY(-${digit}lh)` },
            },
            DIGITS.map((d) => h("span", { class: "h-[1lh]" }, d)),
          ),
        );
      }),
    ),
  );
}
