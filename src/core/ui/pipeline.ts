import { cn } from "../cn";
import { STATUS_META, TONE_TEXT, type Status } from "../status";
import { statusGlyph } from "./status-lamp";
import { h, type VNode } from "../vnode";

export interface PipelineStage {
  id: string;
  label: string;
  status: Status;
  /** Secondary line: duration, count, agent name. */
  detail?: string;
}

export interface PipelineProps {
  stages: PipelineStage[];
  size?: "sm" | "md";
  class?: string;
}

/**
 * The stations a unit of work passes through, left to right.
 * The link *into* a running stage flows; links behind finished stages are solid; the rest are dotted.
 */
export function pipeline({ stages, size = "md", class: className }: PipelineProps): VNode {
  return h(
    "ol",
    { class: cn("flex w-full items-start", className) },
    stages.map((stage, i) => {
      const meta = STATUS_META[stage.status];
      const prev = stages[i - 1];
      const link = meta.active
        ? "flowing"
        : prev?.status === "done" && stage.status !== "idle" && stage.status !== "queued"
          ? "solid"
          : "waiting";
      return h(
        "li",
        {
          key: stage.id,
          class: cn("flex min-w-0 items-start", i > 0 && "flex-1"),
          "aria-current": meta.active ? "step" : undefined,
        },
        i > 0 &&
          h(
            "span",
            {
              "aria-hidden": "true",
              class: cn("mx-1.5 flex min-w-4 flex-1 items-center", size === "sm" ? "h-6" : "h-8"),
            },
            link === "solid" && h("span", { key: "s", class: "h-px w-full bg-ink" }),
            link === "waiting" &&
              h("span", {
                key: "p",
                class:
                  "h-px w-full bg-[linear-gradient(90deg,var(--color-ink-3)_0_2px,transparent_2px_6px)] bg-size-[6px_1px]",
              }),
            link === "flowing" &&
              h("span", {
                key: "f",
                class:
                  "h-0.5 w-full animate-belt bg-[linear-gradient(90deg,var(--color-signal)_0_6px,transparent_6px_12px)] bg-size-[12px_2px]",
                style: { "--bl-belt-shift": "12px" },
              }),
          ),
        h(
          "div",
          { class: "flex min-w-0 flex-col items-start gap-1.5" },
          h(
            "span",
            {
              class: cn(
                "relative inline-flex items-center justify-center rounded-xs border bg-surface transition-colors duration-200",
                size === "sm" ? "size-6" : "size-8",
                stage.status === "idle" ? "border-line" : "border-current",
                TONE_TEXT[meta.tone],
              ),
            },
            meta.active &&
              h("span", {
                "aria-hidden": "true",
                class: "absolute -inset-1 animate-lamp rounded-xs border border-current",
              }),
            h(
              "svg",
              { viewBox: "0 0 12 12", "aria-hidden": "true", class: size === "sm" ? "size-2.5" : "size-3" },
              statusGlyph(stage.status),
            ),
          ),
          h(
            "span",
            { class: "flex min-w-0 flex-col pr-2" },
            h(
              "span",
              {
                "data-part": "label",
                class: cn("label truncate", stage.status === "idle" ? "text-ink-3" : "text-ink"),
              },
              stage.label,
            ),
            size === "md" &&
              h(
                "span",
                { "data-part": "detail", class: "num truncate text-[11px] text-ink-3" },
                stage.detail ?? meta.label,
              ),
            h("span", { class: "sr-only" }, meta.label),
          ),
        ),
      );
    }),
  );
}
