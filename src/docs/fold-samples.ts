/**
 * Framework-free demo data for the groups that fold, the usage table, the copy button and panes that collapse,
 * shared by both docs pages (src/docs/fold-demos.tsx, src/docs-svelte/Fold*.svelte).
 */
import type { Status, UsageRow } from "@/core";

export interface NeedsYouItem {
  id: string;
  status: Status;
  title: string;
  age: string;
}

/** "Needs you": groups of waiting work, one with more than the fold shows, one the server counts higher, one clear. */
export const ITEM_GROUPS: { title: string; count?: number; empty?: string; items: NeedsYouItem[] }[] = [
  {
    title: "Waiting for approval",
    items: [
      { id: "WO-1099", status: "blocked", title: "Drop five deliveries to a gone endpoint", age: "4m" },
      { id: "WO-1100", status: "blocked", title: "Rate-limit the search endpoint", age: "12m" },
      { id: "WO-1104", status: "blocked", title: "Archive runs older than 90 days", age: "31m" },
      { id: "WO-1105", status: "blocked", title: "Show cost per order on the board", age: "1h" },
      { id: "WO-1106", status: "blocked", title: "Retry flaky browser tests once", age: "2h" },
    ],
  },
  {
    title: "Failed",
    // the server knows of six; it sent the latest four
    count: 6,
    items: [
      { id: "WO-1101", status: "failed", title: "Paginate the audit log export", age: "8m" },
      { id: "WO-1087", status: "failed", title: "Fix the flaky checkout test", age: "22m" },
      { id: "WO-1079", status: "failed", title: "Split the dispatcher in two", age: "1h" },
      { id: "WO-1076", status: "failed", title: "Bump the TLS library", age: "3h" },
    ],
  },
  { title: "Questions from agents", empty: "No agent is waiting for an answer.", items: [] },
];

/** What each agent used today: runs, time, share of the day's tokens. */
export const USAGE_ROWS: UsageRow[] = [
  { name: "builder", values: ["42", "3h 12m"], share: 0.46, status: "running" },
  { name: "planner", values: ["18", "41m"], share: 0.21 },
  { name: "tester", values: ["37", "1h 05m"], share: 0.24, status: "failed" },
  { name: "reviewer", values: ["9", "22m"], share: 0.09 },
];
export const USAGE_COLUMNS = ["Runs", "Time"];

export const COPY_SAMPLES = {
  command: "git switch fix/webhook-backoff",
  id: "order:checkout:wo-1093",
};

export const FOLD_TEXT = {
  groups:
    "Each group shows three items, then a button for the rest. Unfolding moves focus to the first item it revealed; the count is the server's when it knows of more than it sent. An empty group says so.",
  usage:
    "A small table: the figures line up across rows, the headers are read but not shown, and at phone width the bar gives way to its percentage.",
  copy: "Copies, then says so for two seconds; a failure stays until the next press. Both are announced.",
  // landmark names of their own: the page already holds a chat, canvas and queue (LY-06)
  chat: "Agent chat",
  canvas: "Plan",
  queue: "Approvals",
  hide: "Hide side panels",
  show: "Show side panels",
  panes:
    "The side panes collapse: they leave the grid and the canvas takes the room. The button names them with aria-controls and says whether they are shown with aria-expanded; the state is the app's.",
};
