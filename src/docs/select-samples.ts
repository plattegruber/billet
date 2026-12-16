/**
 * Framework-free demo data for the things to click in drawings and the board in a narrow pane, shared by both docs
 * pages: a plan graph whose first and last nodes are links, and work orders that carry a link and badges.
 */
import type { BoardCard, BoardColumn, FloorItem, FloorStation, TaskNode, WorkOrder } from "@/core";
import { BOARD_CARDS, BOARD_COLUMNS, PLAN } from "./project";

/** The plan, with Spec and Ship as links: the rest select. */
export const LINKED_PLAN: TaskNode[] = PLAN.map((n) =>
  n.id === "spec" || n.id === "ship" ? { ...n, href: `#plan-${n.id}` } : n,
);

/** The same stages under the names this project uses. */
const PANE_NAMES: Record<string, string> = {
  backlog: "Inbox",
  planned: "Ready",
  building: "In progress",
  review: "In review",
  shipped: "Merged",
};
export const PANE_COLUMNS: BoardColumn[] = BOARD_COLUMNS.map((c) => ({ ...c, label: PANE_NAMES[c.id] ?? c.label }));

const PULLS: Record<string, BoardCard["badges"]> = {
  "WO-1093": [{ label: "PR #431", tone: "info", href: "#pr-431" }],
  "WO-1090": [
    { label: "PR #427", tone: "fail", href: "#pr-427" },
    { label: "CI failing", tone: "fail", variant: "solid" },
  ],
  "WO-1088": [
    { label: "PR #425", tone: "info", href: "#pr-425" },
    { label: "Draft", variant: "hatch" },
  ],
};

/** Buttons on some cards: a stuck order can be retried, one at work can be opened. */
const PANE_ACTIONS: Record<string, BoardCard["actions"]> = {
  "WO-1093": [{ id: "open", label: "Open" }],
  "WO-1090": [
    { id: "retry", label: "Retry" },
    { id: "open", label: "Open" },
  ],
  "WO-1087": [{ id: "retry", label: "Retry" }],
};

/**
 * The board's work orders, each title a link to the order, some with a pull-request badge and buttons. Each card's
 * id is the app's internal one (`order:checkout:wo-1093`); the card shows its `reference` (`WO-1093`) instead.
 */
export const PANE_CARDS: BoardCard[] = BOARD_CARDS.map((c) => ({
  ...c,
  id: `order:checkout:${c.id.toLowerCase()}`,
  reference: c.id,
  href: `#order-${c.id.toLowerCase()}`,
  badges: PULLS[c.id],
  actions: PANE_ACTIONS[c.id],
}));

/** What the last press of a card's button asked for, in words: "Retry WO-1087". */
export function describeAction(cardId: string, actionId: string) {
  const card = PANE_CARDS.find((c) => c.id === cardId);
  const action = card?.actions?.find((a) => a.id === actionId);
  return card && action ? `${action.label} ${card.reference}` : "";
}

/** What the reader chose on the floor, in words: a station by its label and status, an item by its title. */
export function describeChoice(id: string, stations: FloorStation[], orders: WorkOrder[], items: FloorItem[]) {
  const station = stations.find((s) => s.id === id);
  if (station) return `${station.label}: ${station.status}${station.queue ? `, ${station.queue} queued` : ""}`;
  const order = orders.find((o) => o.id === id);
  const item = items.find((i) => i.id === id);
  if (order) return `${order.id} ${order.title}${item ? ` (at ${item.at})` : ""}`;
  return "Nothing selected";
}
