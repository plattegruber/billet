/** Framework-free demo data for the project views, shared by both docs pages. */
import type { BoardCard, BoardColumn, TaskNode, TimelineRow } from "@/core";

export const BOARD_COLUMNS: BoardColumn[] = [
  { id: "backlog", label: "Backlog" },
  { id: "planned", label: "Planned", limit: 3 },
  { id: "building", label: "Building", limit: 3 },
  { id: "review", label: "Review", limit: 2 },
  { id: "shipped", label: "Shipped" },
];

export const BOARD_CARDS: BoardCard[] = [
  {
    id: "WO-1101",
    column: "backlog",
    status: "idle",
    title: "Paginate the audit log export",
    tags: ["api"],
    age: "2d",
  },
  { id: "WO-1102", column: "backlog", status: "idle", title: "Dark-mode tokens for invoices", tags: ["ui"], age: "1d" },
  {
    id: "WO-1099",
    column: "planned",
    status: "queued",
    title: "Retry webhooks with backoff",
    tags: ["api", "infra"],
    assignee: "planner-02",
    age: "3h",
  },
  {
    id: "WO-1100",
    column: "planned",
    status: "queued",
    title: "Rate-limit the search endpoint",
    tags: ["api"],
    assignee: "planner-01",
    age: "41m",
  },
  {
    id: "WO-1093",
    column: "building",
    status: "running",
    title: "Migrate sessions to signed cookies",
    tags: ["auth"],
    assignee: "builder-07",
    age: "12m",
    progress: 0.62,
  },
  {
    id: "WO-1095",
    column: "building",
    status: "running",
    title: "Cache the pricing table",
    tags: ["perf"],
    assignee: "builder-03",
    age: "4m",
    progress: 0.24,
  },
  {
    id: "WO-1090",
    column: "building",
    status: "blocked",
    title: "Upgrade the ORM to v6",
    tags: ["infra"],
    assignee: "builder-11",
    age: "1h 8m",
    progress: 0.8,
  },
  {
    id: "WO-1088",
    column: "review",
    status: "running",
    title: "CSV import for contacts",
    tags: ["ui", "api"],
    assignee: "reviewer-01",
    age: "9m",
    progress: 0.5,
  },
  {
    id: "WO-1087",
    column: "review",
    status: "failed",
    title: "Fix the flaky checkout test",
    tags: ["tests"],
    assignee: "reviewer-02",
    age: "22m",
  },
  {
    id: "WO-1091",
    column: "review",
    status: "queued",
    title: "Add an idempotency key to refunds",
    tags: ["api"],
    age: "6m",
  },
  {
    id: "WO-1084",
    column: "shipped",
    status: "done",
    title: "Trim the Docker image by 40%",
    tags: ["infra"],
    assignee: "builder-03",
    age: "1h",
  },
  {
    id: "WO-1082",
    column: "shipped",
    status: "done",
    title: "Keyboard shortcuts for the queue",
    tags: ["ui"],
    assignee: "builder-07",
    age: "2h",
  },
];

const clock = (t: number) =>
  `${String(Math.floor(t)).padStart(2, "0")}:${String(Math.round((t % 1) * 60)).padStart(2, "0")}`;

/** A day's schedule in hours. */
export const SCHEDULE = {
  start: 9,
  end: 17,
  now: 13.4,
  format: clock,
  ticks: [9, 11, 13, 15, 17].map((at) => ({ at, label: clock(at) })),
  rows: [
    { id: "spec", label: "Write the spec", start: 9, end: 10.2, status: "done" },
    { id: "schema", label: "Schema migration", start: 10.2, end: 11.6, status: "done", after: ["spec"] },
    { id: "api", label: "Session API", start: 11.6, end: 14.6, status: "running", progress: 0.6, after: ["schema"] },
    { id: "ui", label: "Sign-in screens", start: 11.2, end: 13.9, status: "blocked", after: ["spec"] },
    { id: "tests", label: "Integration tests", start: 14.6, end: 15.8, status: "queued", after: ["api", "ui"] },
    { id: "review", label: "Security review", start: 15.8, end: 16.5, status: "idle", after: ["tests"] },
    { id: "ship", label: "Canary release", start: 16.5, end: 17, status: "idle", after: ["review"] },
  ] satisfies TimelineRow[],
};

export const PLAN: TaskNode[] = [
  { id: "spec", label: "Spec", status: "done", detail: "planner-01" },
  { id: "schema", label: "Schema", status: "done", detail: "1m 12s", after: ["spec"] },
  { id: "fixtures", label: "Fixtures", status: "done", detail: "48s", after: ["spec"] },
  { id: "ui", label: "Sign-in", status: "blocked", detail: "needs design", after: ["spec"] },
  { id: "api", label: "Sessions", status: "running", detail: "builder-07", after: ["schema", "fixtures"] },
  { id: "docs", label: "Docs", status: "queued", after: ["api"] },
  { id: "tests", label: "Tests", status: "queued", detail: "waits for 2", after: ["api", "ui"] },
  { id: "review", label: "Review", status: "idle", after: ["docs", "tests"] },
  { id: "ship", label: "Ship", status: "idle", after: ["review"] },
];
