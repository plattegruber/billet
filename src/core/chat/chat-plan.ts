/**
 * The agent's plan as a strip: one closed row that says which step is under way and how far the plan has come, opening
 * to the whole list. It stands above the composer, so it stays one line until the reader asks for more.
 */
import { cn } from "../cn";
import { STATUS_META, TONE_TEXT, type Status } from "../status";
import { disclosure } from "../ui/disclosure";
import { showMarks } from "../ui/marks";
import { statusGlyph } from "../ui/status-lamp";
import { h, type VNode } from "../vnode";
import type { ChatPlanEntry } from "./chat-model";

export interface ChatPlanProps {
  /** The plan as the agent last sent it, in order. */
  entries: ChatPlanEntry[];
  class?: string;
}

/** How an entry's words are set: the one under way stands out, what is finished or stopped steps back. Never struck. */
const PLAN_TEXT: Record<Status, string> = {
  idle: "text-ink-3",
  queued: "text-ink-2",
  running: "font-medium text-ink",
  blocked: "text-ink",
  failed: "text-ink",
  done: "text-ink-3",
};

/** The strip's row and its list sit in the same column as the composer below. */
const PLAN =
  "[&>summary]:px-3 [&>summary]:py-1.5 [&>[data-part=body]]:px-3 [&>[data-part=body]]:pt-0 [&>[data-part=body]]:pb-2";

/** The entries that are entries: a plan read back from storage may hold anything. */
const entriesOf = (entries: unknown): ChatPlanEntry[] =>
  Array.isArray(entries) ? entries.filter((entry) => typeof entry === "object" && entry !== null) : [];
const titleOf = (entry: ChatPlanEntry): string => (typeof entry.title === "string" ? showMarks(entry.title) : "");

const isStatus = (value: unknown): value is Status => typeof value === "string" && Object.hasOwn(STATUS_META, value);

function glyph(status: Status, className: string): VNode {
  return h(
    "svg",
    {
      viewBox: "0 0 12 12",
      "aria-hidden": "true",
      class: cn("size-3 shrink-0", status === "idle" ? "text-ink-3" : TONE_TEXT[STATUS_META[status].tone], className),
    },
    statusGlyph(status),
  );
}

/** Pure helper: how far a plan has come, and the entry to show for it (the one running, else the next unfinished). */
export function planProgress(entries: ChatPlanEntry[]): { done: number; total: number; current: ChatPlanEntry | null } {
  const list = entriesOf(entries);
  return {
    done: list.filter((entry) => entry.status === "done").length,
    total: list.length,
    current: list.find((entry) => entry.status === "running") ?? list.find((entry) => entry.status !== "done") ?? null,
  };
}

/**
 * The plan strip: a closed `<details>` whose row reads "Plan", the glyph and title of the current entry, and
 * "2 / 5" (entries done out of all). Open, it lists every entry with its glyph: the running one is marked
 * `aria-current="step"`, finished ones step back to the third ink. Nothing moves. `null` for an empty plan.
 */
export function chatPlan({ entries, class: className }: ChatPlanProps): VNode | null {
  const list = entriesOf(entries);
  if (list.length === 0) return null;
  const { done, total, current } = planProgress(list);
  const statusOf = (entry: ChatPlanEntry): Status => (isStatus(entry.status) ? entry.status : "idle");
  return disclosure(
    {
      summary: h(
        "span",
        { class: "flex min-w-0 items-center gap-2" },
        h("span", { "data-part": "label", class: "label text-ink-3" }, "Plan"),
        glyph(current ? statusOf(current) : "done", ""),
        h(
          "span",
          { "data-part": "current", class: "relative min-w-0 flex-1 truncate text-sm text-ink" },
          h("span", { class: "sr-only" }, `${STATUS_META[current ? statusOf(current) : "done"].label}: `),
          current ? titleOf(current) : "All steps done",
        ),
        h(
          "span",
          { "data-part": "value", class: "num shrink-0 text-xs text-ink-2" },
          h("span", { "aria-hidden": "true" }, `${done} / ${total}`),
          h("span", { class: "sr-only" }, `${done} of ${total} done`),
        ),
      ),
      class: cn(PLAN, className),
    },
    h(
      "ol",
      {
        // it scrolls once the plan is long, so the keyboard must be able to reach it
        tabindex: 0,
        "aria-label": "Plan",
        class: "relative max-h-48 overflow-y-auto outline-none focus-visible:focus-ring",
      },
      list.map((entry, i) => {
        const status = statusOf(entry);
        return h(
          "li",
          {
            key: i,
            "aria-current": status === "running" ? "step" : undefined,
            class: "flex items-start gap-2 py-1 text-sm leading-5",
          },
          glyph(status, "mt-1"),
          h(
            "span",
            { "data-part": "title", class: cn("min-w-0 flex-1 break-words", PLAN_TEXT[status]) },
            h("span", { class: "sr-only" }, `${STATUS_META[status].label}: `),
            titleOf(entry),
          ),
          entry.priority === "high" &&
            h(
              "span",
              { key: "priority", "data-part": "priority", class: "label shrink-0 leading-5 text-ink-3" },
              "High",
            ),
        );
      }),
    ),
  );
}
