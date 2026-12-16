import { cn } from "../cn";
import { STATUS_META, TONE_TEXT, type Status } from "../status";
import { h, type VNode } from "../vnode";
import { statusGlyph } from "./status-lamp";

export interface UsageRow {
  /** What is being counted: a model, a tool, an agent. */
  name: string;
  /** The row's figures, already formatted ("42", "3m 12s"), in the same order on every row. */
  values: string[];
  /** 0–1 share of the whole, drawn as a thin bar with the percentage beside it. */
  share?: number;
  /** Marks the row with a status glyph (and colours its bar). */
  status?: Status;
}

export interface UsageListProps {
  /** Accessible name of the list, e.g. "Usage by model today". */
  label: string;
  rows: UsageRow[];
  /**
   * What each value is ("Runs", "Time"), in the order of `values`. Read to assistive technology as column headers
   * (visually hidden); with them, the name column is read as "Name" and the share as "Share".
   */
  columns?: string[];
  class?: string;
}

/** A share as a whole percentage, or undefined when there is none to draw (absent or not a number). */
export function sharePercent(share: number | undefined): number | undefined {
  if (share === undefined || !Number.isFinite(share)) return undefined;
  return Math.round(Math.min(1, Math.max(0, share)) * 100);
}

/**
 * Usage in rows: a name, a few figures and a share of the whole on one line each, the figures lined up in columns
 * across rows. A real `<table>` (its headers visually hidden), because a row is one thing measured several ways.
 * At narrow widths the share's bar gives way and its percentage stays.
 */
export function usageList({ label, rows, columns, class: className }: UsageListProps): VNode {
  const shares = rows.some((r) => sharePercent(r.share) !== undefined);
  // once any row has a glyph, the others keep its place, so the names line up
  const glyphs = rows.some((r) => r.status !== undefined);
  const width = Math.max(0, ...rows.map((r) => r.values.length));
  const cell = "py-1.5 pl-3 align-baseline";
  return h(
    "div",
    { class: cn("@container min-w-0", className) },
    h(
      "table",
      { "aria-label": label, class: "w-full border-collapse text-sm leading-5" },
      columns &&
        h(
          "thead",
          { key: "head" },
          h(
            "tr",
            null,
            ["Name", ...Array.from({ length: width }, (_, i) => columns[i] ?? ""), ...(shares ? ["Share"] : [])].map(
              (name, i) => h("th", { key: i, scope: "col", class: "p-0" }, h("span", { class: "sr-only" }, name)),
            ),
          ),
        ),
      h(
        "tbody",
        null,
        rows.map((row, r) => {
          const pct = sharePercent(row.share);
          const meta = row.status ? STATUS_META[row.status] : undefined;
          const tone = meta ? TONE_TEXT[meta.tone === "neutral" ? "info" : meta.tone] : "text-ink-2";
          return h(
            "tr",
            { key: `${r}:${row.name}`, class: "border-b border-line last:border-b-0" },
            h(
              "th",
              {
                scope: "row",
                "data-part": "name",
                class: "w-full py-1.5 text-left align-baseline font-normal text-ink",
              },
              h(
                "span",
                { class: "inline-flex min-w-0 items-baseline gap-1.5 wrap-anywhere" },
                row.status &&
                  h(
                    "svg",
                    {
                      key: "status",
                      viewBox: "0 0 12 12",
                      role: "img",
                      "aria-label": meta!.label,
                      class: cn("size-2.5 shrink-0 self-center", row.status === "idle" ? "text-ink-3" : tone),
                    },
                    statusGlyph(row.status),
                  ),
                !row.status && glyphs && h("span", { key: "gap", "aria-hidden": "true", class: "size-2.5 shrink-0" }),
                row.name,
              ),
            ),
            Array.from({ length: width }, (_, i) =>
              h(
                "td",
                { key: `v${i}`, "data-part": "value", class: cn(cell, "num text-right whitespace-nowrap text-ink-2") },
                row.values[i] ?? "",
              ),
            ),
            shares &&
              h(
                "td",
                { key: "share", "data-part": "share", class: cell },
                pct !== undefined &&
                  h(
                    "span",
                    { class: "flex items-center justify-end gap-2" },
                    h(
                      "span",
                      {
                        "aria-hidden": "true",
                        class: "relative hidden h-1.5 w-12 shrink-0 bg-sunk outline outline-line @sm:block",
                      },
                      h("span", {
                        class: cn(
                          "absolute inset-y-0 left-0 bg-current transition-[width] duration-500 ease-settle",
                          tone,
                        ),
                        style: { width: `${pct}%` },
                      }),
                    ),
                    h("span", { class: "num w-[4ch] text-right text-ink" }, `${pct}%`),
                  ),
              ),
          );
        }),
      ),
    ),
  );
}
