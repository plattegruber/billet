/**
 * Kanban board, framework-free: `board()` draws it, `attachBoard()` adds drag-and-drop and keyboard moves to the
 * rendered DOM, and `moveCard()` is the pure state update. Shells wire the three together.
 */
import { cn } from "../cn";
import { STATUS_META, TONE_TEXT } from "../status";
import { identityPlate } from "./identity-plate";
import { statusGlyph } from "./status-lamp";
import { type WorkOrder } from "./work-order-list";
import { h, type VNode } from "../vnode";

export interface BoardColumn {
  id: string;
  label: string;
  /** Work-in-progress limit. Going over it turns the count to the warn tone and adds a hatched bar. */
  limit?: number;
}

export interface BoardCard extends WorkOrder {
  /** Id of the column the card is in. Order within a column is the order of the `cards` array. */
  column: string;
  tags?: string[];
  /** 0–1 progress, shown as a meter. */
  progress?: number;
}

export interface BoardProps {
  columns: BoardColumn[];
  cards: BoardCard[];
  selectedId?: string;
  /** Accessible name for the board. */
  label: string;
  class?: string;
}

function boardCard(card: BoardCard, column: BoardColumn, selected: boolean): VNode {
  const meta = STATUS_META[card.status];
  const tone = TONE_TEXT[meta.tone === "neutral" ? "info" : meta.tone];
  // Only exceptions are spelled out; the column already says where a healthy card is.
  const exception = card.status === "blocked" || card.status === "failed";
  const pct = card.progress === undefined ? undefined : Math.round(Math.min(1, Math.max(0, card.progress)) * 100);
  return h(
    "li",
    {
      key: card.id,
      "data-card": card.id,
      draggable: "true",
      tabindex: 0,
      "aria-label": `${card.id}: ${card.title}. ${meta.label}${pct !== undefined ? `, ${pct}% complete` : ""}, in ${column.label}.`,
      "aria-keyshortcuts": "Shift+ArrowLeft Shift+ArrowRight Shift+ArrowUp Shift+ArrowDown",
      "aria-current": selected ? "true" : undefined,
      class: cn(
        "relative flex animate-enter cursor-grab flex-col gap-1.5 rounded-sm border bg-surface px-3 pt-2.5 pb-3 outline-none transition-[border-color,box-shadow,opacity] duration-150",
        "hover:border-ink-3 focus-visible:focus-ring active:cursor-grabbing data-dragging:opacity-35",
        // insertion marker while a card is dragged over this one
        "data-before:before:absolute data-before:before:inset-x-0 data-before:before:-top-[5px] data-before:before:h-0.5 data-before:before:bg-ink",
        selected ? "border-ink shadow-plate hover:border-ink" : "border-line",
      ),
    },
    h(
      "div",
      { class: "flex items-center gap-1.5 text-[11px] leading-4" },
      h("svg", { viewBox: "0 0 12 12", "aria-hidden": "true", class: cn("size-2.5 shrink-0", card.status === "idle" ? "text-ink-3" : tone) }, statusGlyph(card.status)),
      h("span", { class: "num text-ink-3" }, card.id),
      exception && h("span", { key: "ex", class: cn("label text-[10px]", tone) }, meta.label),
      card.age && h("span", { key: "age", class: "num ml-auto text-ink-3" }, card.age),
    ),
    h("div", { class: cn("text-[13px] leading-[1.4] font-medium text-pretty", card.status === "done" ? "text-ink-2" : "text-ink") }, card.title),
    (card.assignee || card.tags?.length) &&
      h(
        "div",
        { key: "foot", class: "mt-0.5 flex items-center gap-1.5 text-[11px] leading-4 text-ink-3" },
        card.assignee && identityPlate(card.assignee, false, "size-3.5 p-px border-ink-3 text-ink-2"),
        card.assignee && h("span", { class: "num min-w-0 truncate text-ink-2" }, card.assignee),
        card.tags && card.tags.length > 0 && h("span", { key: "tags", class: cn("shrink-0", card.assignee && "ml-auto") }, card.tags.join(" · ")),
      ),
    pct !== undefined &&
      h(
        "div",
        { key: "progress", "aria-hidden": "true", class: "absolute inset-x-0 bottom-0 h-[3px] bg-line" },
        h("div", { class: cn("h-full bg-current transition-[width] duration-500 ease-settle", tone), style: { width: `${pct}%` } }),
      ),
  );
}

/**
 * A kanban board. Each column shows its count against its WIP limit as a row of pips; a column over its limit
 * gets a hatched warn bar, so the bottleneck is visible before you read a number.
 */
export function board({ columns, cards, selectedId, label, class: className }: BoardProps): VNode {
  return h(
    "div",
    { role: "group", "aria-label": label, class: cn("flex gap-3 overflow-x-auto pb-1", className) },
    columns.map((col) => {
      const mine = cards.filter((c) => c.column === col.id);
      const over = col.limit !== undefined && mine.length > col.limit;
      return h(
        "section",
        { key: col.id, "data-column": col.id, "data-label": col.label, "aria-label": `${col.label}, ${mine.length} cards`, class: "group/col flex min-w-40 flex-1 sm:min-w-52 basis-0 flex-col gap-2" },
        h(
          "header",
          { class: "flex items-center gap-2 px-0.5" },
          h("h4", { class: cn("label", over ? "text-warn" : "text-ink") }, col.label),
          col.limit !== undefined &&
            h(
              "span",
              { key: "pips", "aria-hidden": "true", class: "flex gap-0.5" },
              Array.from({ length: Math.max(col.limit, mine.length) }, (_, i) =>
                h("span", { class: cn("size-1.5", i < mine.length ? (i >= col.limit! ? "bg-warn" : "bg-ink") : "border border-ink-3") }),
              ),
            ),
          h("span", { class: cn("num ml-auto text-xs", over ? "text-warn" : "text-ink-3") }, col.limit !== undefined ? `${mine.length} / ${col.limit}` : String(mine.length)),
        ),
        h(
          "div",
          { class: cn("relative flex min-h-28 flex-1 flex-col rounded-sm bg-sunk outline-1 outline-transparent transition-[outline-color] duration-100 group-data-drop/col:outline-dashed group-data-drop/col:outline-ink") },
          // over the limit: a hatched warn bar across the top of the lane, clear of the cards
          over && h("div", { key: "over", "aria-hidden": "true", class: cn("tx-hatch-dense h-1.5 rounded-t-sm", TONE_TEXT.warn) }),
          h(
            "ul",
            { class: "relative flex flex-1 flex-col gap-1.5 p-1.5" },
            mine.map((c) => boardCard(c, col, c.id === selectedId)),
            mine.length === 0 && h("li", { key: "empty", "aria-hidden": "true", class: "tx-dots label flex flex-1 items-center justify-center rounded-xs text-ink-3" }, h("span", { class: "bg-sunk px-1.5" }, "Empty")),
          ),
        ),
      );
    }),
    h("div", { "data-live": "", "aria-live": "polite", class: "sr-only" }),
  );
}

/** Pure state update: move a card to a column, before another card or (by default) at the end of that column. */
export function moveCard<T extends BoardCard>(cards: T[], id: string, column: string, beforeId?: string): T[] {
  const card = cards.find((c) => c.id === id);
  if (!card || beforeId === id) return cards;
  const rest = cards.filter((c) => c.id !== id);
  const moved = { ...card, column };
  const at = beforeId ? rest.findIndex((c) => c.id === beforeId) : -1;
  if (at >= 0) rest.splice(at, 0, moved);
  else rest.push(moved);
  return rest;
}

export interface BoardHandlers {
  /** A card was dropped or keyboard-moved. Apply it with `moveCard` (or your own store) and re-render. */
  onMove?: (id: string, column: string, beforeId?: string) => void;
  /** A card was clicked or activated with Enter/Space. */
  onSelect?: (id: string) => void;
}

/**
 * Make a rendered board interactive. Mouse: drag a card to any column or between cards.
 * Keyboard: focus a card, then Shift+←/→ moves it across columns and Shift+↑/↓ reorders it; moves are announced.
 * Call once on the element that contains the board; returns a cleanup function.
 */
export function attachBoard(root: HTMLElement, on: BoardHandlers): () => void {
  let dragId: string | null = null;
  const all = (sel: string) => [...root.querySelectorAll<HTMLElement>(sel)];
  const cardOf = (t: EventTarget | null) => (t instanceof Element ? t.closest<HTMLElement>("[data-card]") : null);
  const colOf = (t: EventTarget | null) => (t instanceof Element ? t.closest<HTMLElement>("[data-column]") : null);
  const clear = () => {
    all("[data-drop]").forEach((e) => e.removeAttribute("data-drop"));
    all("[data-before]").forEach((e) => e.removeAttribute("data-before"));
  };
  const announce = (id: string, col: HTMLElement) => {
    const live = root.querySelector("[data-live]");
    if (live) live.textContent = `${id} moved to ${col.dataset.label}.`;
  };

  const dragstart = (e: DragEvent) => {
    const card = cardOf(e.target);
    if (!card || !e.dataTransfer) return;
    dragId = card.dataset.card!;
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", dragId);
    requestAnimationFrame(() => card.setAttribute("data-dragging", ""));
  };
  const dragover = (e: DragEvent) => {
    const col = colOf(e.target);
    if (!dragId || !col) return;
    e.preventDefault();
    clear();
    col.setAttribute("data-drop", "");
    const before = [...col.querySelectorAll<HTMLElement>("[data-card]")].find((c) => {
      const r = c.getBoundingClientRect();
      return c.dataset.card !== dragId && e.clientY < r.top + r.height / 2;
    });
    before?.setAttribute("data-before", "");
  };
  const drop = (e: DragEvent) => {
    const col = colOf(e.target);
    if (!dragId || !col) return;
    e.preventDefault();
    on.onMove?.(dragId, col.dataset.column!, col.querySelector<HTMLElement>("[data-before]")?.dataset.card);
    announce(dragId, col);
  };
  const dragend = () => {
    clear();
    all("[data-dragging]").forEach((e) => e.removeAttribute("data-dragging"));
    dragId = null;
  };
  const click = (e: MouseEvent) => {
    const card = cardOf(e.target);
    if (card) on.onSelect?.(card.dataset.card!);
  };
  const keydown = (e: KeyboardEvent) => {
    const card = cardOf(e.target);
    const col = colOf(card);
    if (!card || !col) return;
    const id = card.dataset.card!;
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      on.onSelect?.(id);
      return;
    }
    if (!e.shiftKey) return;
    const cols = all("[data-column]");
    const siblings = [...col.querySelectorAll<HTMLElement>("[data-card]")];
    const i = siblings.indexOf(card);
    let target: HTMLElement | undefined = col;
    let before: string | undefined;
    if (e.key === "ArrowLeft") target = cols[cols.indexOf(col) - 1];
    else if (e.key === "ArrowRight") target = cols[cols.indexOf(col) + 1];
    else if (e.key === "ArrowUp" && i > 0) before = siblings[i - 1].dataset.card;
    else if (e.key === "ArrowDown" && i < siblings.length - 1) before = siblings[i + 2]?.dataset.card;
    else return;
    if (!target) return;
    e.preventDefault();
    on.onMove?.(id, target.dataset.column!, before);
    announce(id, target);
    // the shell re-renders; put focus back on the moved card
    requestAnimationFrame(() => requestAnimationFrame(() => root.querySelector<HTMLElement>(`[data-card="${CSS.escape(id)}"]`)?.focus()));
  };

  root.addEventListener("dragstart", dragstart);
  root.addEventListener("dragover", dragover);
  root.addEventListener("drop", drop);
  root.addEventListener("dragend", dragend);
  root.addEventListener("click", click);
  root.addEventListener("keydown", keydown);
  return () => {
    root.removeEventListener("dragstart", dragstart);
    root.removeEventListener("dragover", dragover);
    root.removeEventListener("drop", drop);
    root.removeEventListener("dragend", dragend);
    root.removeEventListener("click", click);
    root.removeEventListener("keydown", keydown);
  };
}
