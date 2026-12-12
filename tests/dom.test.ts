// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { toHtml } from "../src/core/vnode";
import { attachBoard, board } from "../src/core/ui/board";
import { dataTable, tableIntent } from "../src/core/ui/data-table";
import { attachMenu, menu } from "../src/core/ui/menu";

const mount = (html: string) => {
  const root = document.createElement("div");
  root.innerHTML = html;
  document.body.append(root);
  return root;
};
const key = (el: Element, k: string, shiftKey = false) =>
  el.dispatchEvent(new KeyboardEvent("keydown", { key: k, shiftKey, bubbles: true, cancelable: true }));
afterEach(() => (document.body.innerHTML = ""));

describe("attachMenu", () => {
  const items = [
    { id: "a", label: "A" },
    { id: "b", label: "B", disabled: true },
    { id: "c", label: "C" },
  ];
  const setup = () => {
    const root = mount(toHtml(menu({ label: "Actions", items })));
    const onSelect = vi.fn();
    const off = attachMenu(root, { onSelect });
    const trigger = root.querySelector<HTMLElement>("[data-menu-trigger]")!;
    const list = root.querySelector<HTMLElement>("[role=menu]")!;
    return { root, onSelect, off, trigger, list };
  };
  it("opens on click, focuses the first item and reports expanded", () => {
    const { trigger, list } = setup();
    trigger.click();
    expect(list.hasAttribute("data-open")).toBe(true);
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    expect(document.activeElement?.textContent).toBe("A");
  });
  it("arrows wrap and skip disabled items; Escape closes and refocuses the trigger", () => {
    const { trigger, list } = setup();
    trigger.focus();
    key(trigger, "ArrowDown");
    key(document.activeElement!, "ArrowDown");
    expect(document.activeElement?.textContent).toBe("C");
    key(document.activeElement!, "ArrowDown");
    expect(document.activeElement?.textContent).toBe("A");
    key(document.activeElement!, "End");
    expect(document.activeElement?.textContent).toBe("C");
    key(document.activeElement!, "Escape");
    expect(list.hasAttribute("data-open")).toBe(false);
    expect(document.activeElement).toBe(trigger);
  });
  it("choosing an item closes the menu and reports its id", () => {
    const { trigger, list, onSelect } = setup();
    trigger.click();
    list.querySelector<HTMLElement>('[data-id="c"]')!.click();
    expect(onSelect).toHaveBeenCalledWith("c");
    expect(list.hasAttribute("data-open")).toBe(false);
  });
  it("cleanup removes the listeners", () => {
    const { trigger, list, off } = setup();
    off();
    trigger.click();
    expect(list.hasAttribute("data-open")).toBe(false);
  });
});

describe("attachBoard (keyboard)", () => {
  const columns = [
    { id: "todo", label: "To do" },
    { id: "doing", label: "Doing" },
  ];
  const cards = [
    { id: "a", title: "First", column: "todo", status: "queued" as const },
    { id: "b", title: "Second", column: "todo", status: "queued" as const },
  ];
  const setup = (movable = true) => {
    const root = mount(toHtml(board({ label: "Board", columns, cards, movable })));
    const onMove = vi.fn();
    const onSelect = vi.fn();
    attachBoard(root, { onMove, onSelect });
    return { root, onMove, onSelect, card: (id: string) => root.querySelector<HTMLElement>(`[data-card="${id}"]`)! };
  };
  it("Shift+arrows report moves across and within columns, and announce them", () => {
    const { root, onMove, card } = setup();
    key(card("a"), "ArrowRight", true);
    expect(onMove).toHaveBeenLastCalledWith("a", "doing", undefined);
    expect(root.querySelector("[data-live]")?.textContent).toBe("a moved to Doing.");
    key(card("b"), "ArrowUp", true);
    expect(onMove).toHaveBeenLastCalledWith("b", "todo", "a");
    key(card("a"), "ArrowLeft", true);
    expect(onMove).toHaveBeenCalledTimes(2);
  });
  it("Enter selects; plain arrows do nothing", () => {
    const { onMove, onSelect, card } = setup();
    key(card("a"), "Enter");
    expect(onSelect).toHaveBeenCalledWith("a");
    key(card("a"), "ArrowRight");
    expect(onMove).not.toHaveBeenCalled();
  });
  it("a board without movable cards cannot be rearranged", () => {
    const { onMove, card } = setup(false);
    expect(card("a").hasAttribute("draggable")).toBe(false);
    key(card("a"), "ArrowRight", true);
    expect(onMove).not.toHaveBeenCalled();
  });
});

describe("dataTable", () => {
  const html = toHtml(
    dataTable({
      label: "Runs",
      selectable: true,
      sort: { column: "n", direction: "desc" },
      columns: [
        { id: "id", label: "Run" },
        { id: "n", label: "N", numeric: true, sortable: true },
      ],
      rows: [{ id: "r1", cells: { id: "R-1", n: "4" } }],
    }),
  );
  it("marks the sorted column and reads clicks as intent", () => {
    const root = mount(html);
    expect(root.querySelector("th[aria-sort]")?.getAttribute("aria-sort")).toBe("descending");
    expect(tableIntent(root.querySelector("[data-sort] svg"))).toEqual({ sort: "n" });
    expect(tableIntent(root.querySelector("tbody td:last-child"))).toEqual({ select: "r1" });
    expect(tableIntent(root.querySelector("caption"))).toBeUndefined();
  });
  it("gives a selectable row a real button, and an empty table a message", () => {
    const root = mount(html);
    expect(root.querySelector("tbody button")?.textContent).toBe("R-1");
    expect(toHtml(dataTable({ label: "x", columns: [{ id: "a", label: "A" }], rows: [], empty: "No runs" }))).toContain(
      "No runs",
    );
  });
});
