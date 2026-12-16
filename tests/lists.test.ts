// @vitest-environment jsdom
// Board cards with a reference and buttons, panes that collapse, a group that folds, a usage table, a copy button:
// the core helpers and controllers.
import { afterEach, describe, expect, it, vi } from "vitest";
import { toHtml } from "../src/core/vnode";
import { attachBoard, board, type BoardCard } from "../src/core/ui/board";
import {
  COPY_CONFIRM_MS,
  copyAnnouncement,
  copyButtonContent,
  copyWords,
  createCopy,
} from "../src/core/ui/copy-button";
import { focusRevealed, itemGroupFold } from "../src/core/ui/item-group";
import { attachPanes, PANES, paneToggle, panesColumns, splitTracks } from "../src/core/ui/panes";
import { sharePercent, usageList } from "../src/core/ui/usage-list";

const mount = (html: string) => {
  const root = document.createElement("div");
  root.innerHTML = html;
  document.body.append(root);
  return root;
};
const disposers: (() => void)[] = [];
afterEach(() => {
  disposers.splice(0).forEach((off) => off());
  document.body.innerHTML = "";
  vi.useRealTimers();
});
const key = (el: Element, k: string, shiftKey = false) =>
  el.dispatchEvent(new KeyboardEvent("keydown", { key: k, shiftKey, bubbles: true, cancelable: true }));

// ── Board: reference and actions ─────────────────────────────────────────────────────────────────────────────────
describe("board cards with a reference and actions", () => {
  const columns = [
    { id: "todo", label: "To do" },
    { id: "doing", label: "Doing" },
  ];
  const cards: BoardCard[] = [
    {
      id: "todo:keen-brook:skr.md",
      reference: "WO-1093",
      title: "Sign the cookies",
      column: "todo",
      status: "failed",
      actions: [
        { id: "retry", label: "Retry" },
        { id: "open", label: "Open" },
      ],
    },
    { id: "plain", title: "No reference", column: "todo", status: "queued" },
  ];
  const setup = (movable = true) => {
    const root = mount(toHtml(board({ label: "Board", columns, cards, movable })));
    const on = { onMove: vi.fn(), onSelect: vi.fn(), onAction: vi.fn() };
    disposers.push(attachBoard(root, on));
    const card = (id: string) => root.querySelector<HTMLElement>(`[data-card="${CSS.escape(id)}"]`)!;
    const action = (id: string, a: string) => card(id).querySelector<HTMLElement>(`[data-action="${a}"]`)!;
    return { root, ...on, card, action };
  };

  it("shows and names the card by its reference; the id stays the key", () => {
    const { card } = setup();
    const c = card("todo:keen-brook:skr.md");
    expect(c.querySelector('[data-part="id"]')!.textContent).toBe("WO-1093");
    expect(c.getAttribute("aria-label")).toMatch(/^WO-1093: Sign the cookies\./);
    expect(c.textContent).not.toContain("keen-brook");
  });
  it("without a reference the id is shown, as before", () => {
    const { card } = setup();
    expect(card("plain").querySelector('[data-part="id"]')!.textContent).toBe("plain");
    expect(card("plain").getAttribute("aria-label")).toMatch(/^plain: /);
  });
  it("selecting and moving report the id, and the move is announced by the reference", () => {
    const { root, card, onSelect, onMove } = setup();
    key(card("todo:keen-brook:skr.md"), "Enter");
    expect(onSelect).toHaveBeenCalledWith("todo:keen-brook:skr.md");
    key(card("todo:keen-brook:skr.md"), "ArrowRight", true);
    expect(onMove).toHaveBeenCalledWith("todo:keen-brook:skr.md", "doing", undefined);
    expect(root.querySelector("[data-live]")!.textContent).toBe("WO-1093 moved to Doing.");
  });
  it("actions are secondary buttons after the card in tab order, never primary", () => {
    const { card } = setup();
    const buttons = [...card("todo:keen-brook:skr.md").querySelectorAll("button")];
    expect(buttons.map((b) => b.textContent)).toEqual(["Retry", "Open"]);
    for (const b of buttons) {
      expect(b.type).toBe("button");
      expect(b.className).not.toContain("bg-signal");
      expect(b.hasAttribute("tabindex")).toBe(false);
    }
    expect(card("todo:keen-brook:skr.md").tabIndex).toBe(0);
    expect(card("plain").querySelector('[data-part="actions"]')).toBeNull();
  });
  it("a click on an action reports it, and does not select the card", () => {
    const { action, onAction, onSelect } = setup();
    action("todo:keen-brook:skr.md", "open").click();
    expect(onAction).toHaveBeenCalledWith("todo:keen-brook:skr.md", "open");
    expect(onSelect).not.toHaveBeenCalled();
  });
  it("Enter, Space and Shift+arrows on an action neither select nor move the card", () => {
    const { action, onSelect, onMove } = setup();
    const retry = action("todo:keen-brook:skr.md", "retry");
    key(retry, "Enter");
    key(retry, " ");
    key(retry, "ArrowRight", true);
    expect(onSelect).not.toHaveBeenCalled();
    expect(onMove).not.toHaveBeenCalled();
  });
  it("a drag that starts on an action does not lift the card", () => {
    const { card, action } = setup();
    const retry = action("todo:keen-brook:skr.md", "retry");
    retry.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    const e = new Event("dragstart", { bubbles: true, cancelable: true });
    Object.assign(e, { dataTransfer: { setData() {}, effectAllowed: "" } });
    card("todo:keen-brook:skr.md").dispatchEvent(e);
    expect(e.defaultPrevented).toBe(true);
    // and one that starts on the card itself still does
    card("todo:keen-brook:skr.md").dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    const ok = new Event("dragstart", { bubbles: true, cancelable: true });
    Object.assign(ok, { dataTransfer: { setData() {}, effectAllowed: "" } });
    card("todo:keen-brook:skr.md").dispatchEvent(ok);
    expect(ok.defaultPrevented).toBe(false);
  });
});

// ── Panes ────────────────────────────────────────────────────────────────────────────────────────────────────────
describe("panes that collapse", () => {
  it("splits a track list, keeping functions and line names whole", () => {
    expect(splitTracks(" 20rem  minmax(0, 1fr) [side] 24rem ")).toEqual(["20rem", "minmax(0, 1fr)", "[side]", "24rem"]);
  });
  it("a collapsed pane's track leaves the list", () => {
    const cols = "20rem minmax(0,1fr) 24rem";
    expect(panesColumns(cols, [false, false, false])).toBe(cols);
    expect(panesColumns(cols, [true, false, true])).toBe("minmax(0,1fr)");
    expect(panesColumns(cols, [false, false, true])).toBe("20rem minmax(0,1fr)");
    expect(panesColumns(cols, [true, true, true])).toBe("none");
  });
  it("without columns, or when tracks and panes do not pair up, the list is left as given", () => {
    expect(panesColumns(undefined, [true, false])).toBeUndefined();
    expect(panesColumns("repeat(3, 1fr)", [true, false, false])).toBe("repeat(3, 1fr)");
  });
  it("attachPanes follows panes as they are hidden and shown", async () => {
    const grid = mount("<div></div><div></div><div></div>");
    disposers.push(attachPanes(grid, "20rem minmax(0,1fr) 24rem"));
    expect(grid.style.getPropertyValue("--panes")).toBe("20rem minmax(0,1fr) 24rem");
    grid.children[0].setAttribute("hidden", "");
    grid.children[2].setAttribute("hidden", "");
    await Promise.resolve();
    expect(grid.style.getPropertyValue("--panes")).toBe("minmax(0,1fr)");
    grid.children[0].removeAttribute("hidden");
    await Promise.resolve();
    expect(grid.style.getPropertyValue("--panes")).toBe("20rem minmax(0,1fr)");
  });
  it("a rule is drawn only before a pane that follows a shown one", () => {
    const pane = PANES.pane();
    expect(pane).toContain("@3xl:[:not([hidden])~&]:border-l");
    expect(pane).not.toContain("not-first");
  });
  it("the toggle names every pane it controls and says whether they are shown", () => {
    expect(paneToggle({ controls: ["chat", "queue"], collapsed: true })).toEqual({
      "aria-controls": "chat queue",
      "aria-expanded": false,
    });
    expect(paneToggle({ controls: "chat", collapsed: false })).toEqual({
      "aria-controls": "chat",
      "aria-expanded": true,
    });
  });
});

// ── Item group ───────────────────────────────────────────────────────────────────────────────────────────────────
describe("itemGroupFold", () => {
  it("folds after the limit and words the button", () => {
    expect(itemGroupFold({ total: 7 })).toEqual({ shown: 3, hidden: 4, more: "Show 4 more" });
    expect(itemGroupFold({ total: 7, expanded: true })).toEqual({ shown: 7, hidden: 0, more: "Show fewer" });
    expect(itemGroupFold({ total: 7, limit: 5 })).toEqual({ shown: 5, hidden: 2, more: "Show 2 more" });
  });
  it("has nothing to fold at or under the limit, or when empty", () => {
    expect(itemGroupFold({ total: 3 })).toEqual({ shown: 3, hidden: 0, more: null });
    expect(itemGroupFold({ total: 3, expanded: true })).toEqual({ shown: 3, hidden: 0, more: null });
    expect(itemGroupFold({ total: 0 })).toEqual({ shown: 0, hidden: 0, more: null });
  });
  it("a limit of zero or less folds everything; a fractional one rounds down", () => {
    expect(itemGroupFold({ total: 2, limit: 0 })).toEqual({ shown: 0, hidden: 2, more: "Show 2 more" });
    expect(itemGroupFold({ total: 2, limit: -1 }).shown).toBe(0);
    expect(itemGroupFold({ total: 5, limit: 2.7 }).shown).toBe(2);
  });
  it("focusRevealed focuses the item without leaving it a focus target", () => {
    const list = mount("<li>a</li><li>b</li><li>c</li>");
    focusRevealed(list, 1);
    expect(document.activeElement).toBe(list.children[1]);
    (list.children[1] as HTMLElement).blur();
    expect(list.children[1].hasAttribute("tabindex")).toBe(false);
    focusRevealed(list, 9); // not there: nothing happens
    expect(document.activeElement).toBe(document.body);
  });
});

// ── Usage list ───────────────────────────────────────────────────────────────────────────────────────────────────
describe("usageList", () => {
  const rows = [
    { name: "builder", values: ["42", "3h 12m"], share: 0.46, status: "failed" as const },
    { name: "planner", values: ["18", "41m"] },
  ];
  const table = (extra: object = {}) =>
    mount(toHtml(usageList({ label: "Usage today", rows, ...extra }))).querySelector("table")!;
  it("is a named table: a row header per row, the figures as cells in columns", () => {
    const t = table();
    expect(t.getAttribute("aria-label")).toBe("Usage today");
    const trs = [...t.querySelectorAll("tbody tr")];
    expect(trs).toHaveLength(2);
    expect(trs[0].querySelector('th[scope="row"]')!.textContent).toContain("builder");
    expect([...trs[0].querySelectorAll('[data-part="value"]')].map((c) => c.textContent)).toEqual(["42", "3h 12m"]);
    expect(trs[0].querySelector('[data-part="share"]')!.textContent).toBe("46%");
    // every row keeps the share column, so cells line up
    expect(trs[1].querySelectorAll("td")).toHaveLength(3);
    expect(t.querySelector("thead")).toBeNull();
  });
  it("names its columns for assistive technology when told what each value is", () => {
    const heads = [...table({ columns: ["Runs", "Time"] }).querySelectorAll('thead th[scope="col"]')];
    expect(heads.map((h) => h.textContent)).toEqual(["Name", "Runs", "Time", "Share"]);
    expect(heads.every((h) => h.querySelector(".sr-only"))).toBe(true);
  });
  it("a status is a named glyph, not colour alone", () => {
    const glyph = table().querySelector('th[scope="row"] svg[role="img"]')!;
    expect(glyph.getAttribute("aria-label")).toBe("Failed");
  });
  it("draws no share column when no row has one, and never prints NaN", () => {
    const t = mount(
      toHtml(usageList({ label: "u", rows: [{ name: "x", values: ["1"], share: Number.NaN }] })),
    ).querySelector("table")!;
    expect(t.querySelector('[data-part="share"]')).toBeNull();
    expect(t.textContent).not.toContain("NaN");
    expect(sharePercent(1.4)).toBe(100);
    expect(sharePercent(-1)).toBe(0);
    expect(sharePercent(undefined)).toBeUndefined();
  });
  it("an empty list is an empty table, not an error", () => {
    const t = mount(toHtml(usageList({ label: "u", rows: [] }))).querySelector("table")!;
    expect(t.querySelectorAll("tbody tr")).toHaveLength(0);
  });
});

// ── Copy ─────────────────────────────────────────────────────────────────────────────────────────────────────────
describe("copy button", () => {
  it("words and announcements for each state", () => {
    expect(copyWords("idle")).toBe("Copy");
    expect(copyWords("idle", "Copy the id")).toBe("Copy the id");
    expect(copyWords("done", "Copy the id")).toBe("Copied");
    expect(copyWords("failed")).toBe("Copy failed");
    expect(copyAnnouncement("idle")).toBe("");
    expect(copyAnnouncement("done")).toBe("Copied");
  });
  it("the content pairs each state with its glyph; icon-only leaves the words to the label", () => {
    const html = (state: "idle" | "done" | "failed", iconOnly = false) =>
      mount(toHtml(copyButtonContent({ state, iconOnly })));
    expect(html("done").querySelector("svg")!.getAttribute("class")).toContain("text-ok");
    expect(html("failed").querySelector("svg")!.getAttribute("class")).toContain("text-fail");
    expect(html("done").textContent).toBe("Copied");
    expect(html("done", true).textContent).toBe("");
  });
  it("copies, says so, and goes back to ready after the delay", async () => {
    vi.useFakeTimers();
    const write = vi.fn(() => Promise.resolve());
    const onChange = vi.fn();
    const c = createCopy(onChange, { write });
    disposers.push(c.dispose);
    await c.copy("hello");
    expect(write).toHaveBeenCalledWith("hello");
    expect(onChange).toHaveBeenLastCalledWith("done");
    vi.advanceTimersByTime(COPY_CONFIRM_MS - 1);
    expect(onChange).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1);
    expect(onChange).toHaveBeenLastCalledWith("idle");
  });
  it("a failure stays until the next press", async () => {
    vi.useFakeTimers();
    const onChange = vi.fn();
    const c = createCopy(onChange, { write: () => Promise.reject(new Error("denied")) });
    disposers.push(c.dispose);
    await c.copy("x");
    expect(onChange).toHaveBeenLastCalledWith("failed");
    vi.advanceTimersByTime(COPY_CONFIRM_MS * 10);
    expect(onChange).toHaveBeenCalledTimes(1);
  });
  it("no clipboard at all is a failure, not a crash", async () => {
    const onChange = vi.fn();
    const saved = Object.getOwnPropertyDescriptor(navigator, "clipboard");
    Object.defineProperty(navigator, "clipboard", { value: undefined, configurable: true });
    try {
      await createCopy(onChange).copy("x");
    } finally {
      if (saved) Object.defineProperty(navigator, "clipboard", saved);
      else delete (navigator as { clipboard?: unknown }).clipboard;
    }
    expect(onChange).toHaveBeenLastCalledWith("failed");
  });
  it("a second press restarts the delay; after dispose nothing is reported", async () => {
    vi.useFakeTimers();
    const onChange = vi.fn();
    const c = createCopy(onChange, { write: () => Promise.resolve() });
    await c.copy("a");
    vi.advanceTimersByTime(COPY_CONFIRM_MS - 100);
    await c.copy("b");
    vi.advanceTimersByTime(COPY_CONFIRM_MS - 100);
    expect(onChange).not.toHaveBeenCalledWith("idle");
    c.dispose();
    vi.advanceTimersByTime(COPY_CONFIRM_MS);
    expect(onChange).not.toHaveBeenCalledWith("idle");
  });
});
