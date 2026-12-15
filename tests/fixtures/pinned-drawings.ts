/** Inputs whose drawing is pinned in `pinned-drawings.json`: the markup each made before selection and `fit` existed. */
import type { TaskNode } from "../../src/core/charts/task-graph";
import type { FactoryFloorProps } from "../../src/core/iso/factory-floor";

export const PIN_PLAN: TaskNode[] = [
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

const stations: FactoryFloorProps["stations"] = [
  { id: "intake", label: "Intake", status: "done", variant: "dock" },
  { id: "plan", label: "Plan", status: "running", load: 0.4, queue: 2, agents: 1 },
  { id: "build", label: "Build", status: "running", load: 0.8, queue: 5, agents: 2 },
  { id: "test", label: "Test", status: "blocked", queue: 1 },
  { id: "review", label: "Review", status: "queued" },
  { id: "ship", label: "Ship", status: "idle", variant: "dock" },
];

export const PIN_FLOORS: FactoryFloorProps[] = [
  { stations: stations.slice(1, 5), title: "LINE", rework: { from: "test", to: "build", active: true } },
  {
    stations,
    rovers: 2,
    highlight: "WO-3",
    unit: 24,
    items: [
      { id: "WO-1", at: "intake" },
      { id: "WO-2", at: "plan", status: "running" },
      ...["WO-3", "WO-4", "WO-5", "WO-6", "WO-7", "WO-8"].map((id) => ({ id, at: "build", status: "queued" as const })),
      { id: "WO-9", at: "test", status: "blocked" },
      { id: "WO-10", at: "ship", status: "done" },
    ],
  },
];
