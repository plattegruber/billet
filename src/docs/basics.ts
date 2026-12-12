import type { MenuItem, TableColumn, TableRow } from "@/core";

/** Demo data for the table, menu and form panels. Shared by both docs apps. */

export const RUN_COLUMNS: TableColumn[] = [
  { id: "run", label: "Run", sortable: true },
  { id: "status", label: "Status", sortable: true },
  { id: "agent", label: "Agent", sortable: true },
  { id: "duration", label: "Duration", numeric: true, sortable: true },
  { id: "tokens", label: "Tokens", numeric: true, sortable: true },
];

const run = (
  id: string,
  status: TableRow["cells"][string],
  agent: string,
  seconds: number,
  tokens: number,
): TableRow => ({
  id,
  cells: {
    run: id,
    status,
    agent,
    duration: { text: `${Math.floor(seconds / 60)}m ${String(seconds % 60).padStart(2, "0")}s`, sortValue: seconds },
    tokens: { text: tokens.toLocaleString("en-US"), sortValue: tokens },
  },
});

export const RUN_ROWS: TableRow[] = [
  run("R-2291", { text: "Shipped", status: "done" }, "Builder-1", 552, 184200),
  run("R-2292", { text: "Testing", status: "running" }, "Tester-2", 68, 41800),
  run("R-2293", { text: "Tests failed", status: "failed" }, "Builder-2", 301, 96400),
  run("R-2294", { text: "Needs review", status: "blocked" }, "Reviewer-1", 1260, 12900),
  run("R-2295", { text: "Queued", status: "queued" }, "—", 0, 0),
];

export const ORDER_ACTIONS: MenuItem[] = [
  { id: "retry", label: "Retry run", kbd: "R" },
  { id: "requeue", label: "Requeue" },
  { id: "reassign", label: "Reassign…", disabled: true },
  { id: "scrap", label: "Scrap order", danger: true },
];

export const STATIONS = ["Plan", "Build", "Test", "Review"];
