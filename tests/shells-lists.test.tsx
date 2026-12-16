// @vitest-environment jsdom
// Board actions, collapsing panes, ItemGroup, UsageList and CopyButton, mounted in both frameworks: the same props
// must give the same DOM facts and the same callbacks.
import { act, useState, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { flushSync, mount, tick, unmount } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { COPY_CONFIRM_MS } from "../src/core/ui/copy-button";
import { Board } from "../src/react/board";
import { CopyButton } from "../src/react/copy-button";
import { ItemGroup } from "../src/react/item-group";
import { Pane, Panes } from "../src/react/panes";
import { UsageList } from "../src/react/usage-list";
import SvelteBoard from "../src/svelte/Board.svelte";
import SvelteCopyButton from "../src/svelte/CopyButton.svelte";
import SvelteUsageList from "../src/svelte/UsageList.svelte";
import ListsItemGroup from "./fixtures/ListsItemGroup.svelte";
import ListsItemGroupBound from "./fixtures/ListsItemGroupBound.svelte";
import ListsPanes from "./fixtures/ListsPanes.svelte";
import { reactive } from "./fixtures/props.svelte";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const SHELLS = ["react", "svelte"] as const;
const cleanups: (() => void)[] = [];
afterEach(() => {
  cleanups.splice(0).forEach((fn) => fn());
  document.body.innerHTML = "";
  vi.useRealTimers();
});
const host = () => document.body.appendChild(document.createElement("div"));

/** Mount a React view of `props`; `set` re-renders it with some of them changed, as a parent would. */
function react<P extends object>(view: (props: P) => ReactNode, initial: P = {} as P) {
  const el = host();
  let props = initial;
  let root!: Root;
  act(() => {
    root = createRoot(el);
    root.render(view(props));
  });
  cleanups.push(() => act(() => root.unmount()));
  const set = (next: Partial<P>) => {
    props = { ...props, ...next };
    act(() => root.render(view(props)));
  };
  return { el, set };
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function svelte<P extends object>(component: any, initial: P = {} as P) {
  const el = host();
  const props = reactive({ ...initial });
  const instance = mount(component, { target: el, props });
  flushSync();
  cleanups.push(() => unmount(instance));
  const set = (next: Partial<P>) => {
    Object.assign(props, next);
    flushSync();
  };
  return { el, set };
}
const click = (el: Element) => act(() => (el as HTMLElement).click());
/** Let a promise chain settle (a clipboard write, a Svelte `tick`), inside `act` for React. */
const settle = () =>
  act(async () => {
    for (let i = 0; i < 5; i++) await Promise.resolve();
    flushSync();
  });

// ── Board ────────────────────────────────────────────────────────────────────────────────────────────────────────
describe.each(SHELLS)("%s Board with a reference and actions", (shell) => {
  const props = () => ({
    label: "Board",
    columns: [{ id: "todo", label: "To do" }],
    cards: [
      {
        id: "todo:keen-brook:skr.md",
        reference: "WO-1093",
        title: "Sign the cookies",
        column: "todo",
        status: "failed" as const,
        actions: [{ id: "retry", label: "Retry" }],
      },
    ],
    onSelect: vi.fn(),
    onAction: vi.fn(),
  });
  const setup = () => {
    const p = props();
    const m = shell === "react" ? react((q: typeof p) => <Board {...q} />, p) : svelte(SvelteBoard, p);
    return { ...m, p, card: m.el.querySelector<HTMLElement>("[data-card]")! };
  };
  it("shows the reference, keys by id, and reports an action with the card's id", () => {
    const { p, card } = setup();
    expect(card.dataset.card).toBe("todo:keen-brook:skr.md");
    expect(card.querySelector('[data-part="id"]')!.textContent).toBe("WO-1093");
    click(card.querySelector('[data-action="retry"]')!);
    expect(p.onAction).toHaveBeenCalledWith("todo:keen-brook:skr.md", "retry");
    expect(p.onSelect).not.toHaveBeenCalled();
    click(card);
    expect(p.onSelect).toHaveBeenCalledWith("todo:keen-brook:skr.md");
  });
  it("calls the latest onAction, not the one it was mounted with", () => {
    const { set, card, p } = setup();
    const next = vi.fn();
    set({ onAction: next });
    click(card.querySelector('[data-action="retry"]')!);
    expect(next).toHaveBeenCalledWith("todo:keen-brook:skr.md", "retry");
    expect(p.onAction).not.toHaveBeenCalled();
  });
});

// ── Panes ────────────────────────────────────────────────────────────────────────────────────────────────────────
describe.each(SHELLS)("%s Panes with collapsed panes", (shell) => {
  const setup = (initial: { columns?: string; hidden?: boolean }) => {
    const m =
      shell === "react"
        ? react(
            ({ columns, hidden }: { columns?: string; hidden?: boolean }) => (
              <Panes columns={columns} data-id="panes">
                <Pane id="chat" label="Chat" collapsed={hidden}>
                  <p>Chat</p>
                </Pane>
                <Pane label="Canvas">
                  <p>Canvas</p>
                </Pane>
                <Pane id="queue" label="Queue" collapsed={hidden}>
                  <p>Queue</p>
                </Pane>
              </Panes>
            ),
            initial,
          )
        : svelte(ListsPanes, initial);
    const grid = () => m.el.querySelector<HTMLElement>('[data-part="grid"]')!;
    const panes = () => [...grid().children] as HTMLElement[];
    return { ...m, grid, panes };
  };
  it("a collapsed pane is hidden and its track leaves the grid; showing it brings both back", async () => {
    const { grid, panes, set } = setup({ columns: "20rem minmax(0,1fr) 24rem", hidden: true });
    await settle();
    expect(panes().map((p) => p.hidden)).toEqual([true, false, true]);
    expect(grid().style.getPropertyValue("--panes")).toBe("minmax(0,1fr)");
    set({ hidden: false });
    await settle();
    expect(panes().map((p) => p.hidden)).toEqual([false, false, false]);
    expect(grid().style.getPropertyValue("--panes")).toBe("20rem minmax(0,1fr) 24rem");
  });
  it("with equal columns there is no track list to change", async () => {
    const { grid, panes } = setup({ hidden: true });
    await settle();
    expect(panes()[0].hidden).toBe(true);
    expect(grid().style.getPropertyValue("--panes")).toBe("");
  });
  it("new columns are followed", async () => {
    const { grid, set } = setup({ columns: "20rem minmax(0,1fr) 24rem", hidden: true });
    set({ columns: "10rem 2fr 10rem" });
    await settle();
    expect(grid().style.getPropertyValue("--panes")).toBe("2fr");
  });
});

// ── ItemGroup ────────────────────────────────────────────────────────────────────────────────────────────────────
interface GroupCase {
  items: string[];
  count?: number;
  limit?: number;
  empty?: string;
  expanded?: boolean;
  onExpandedChange?: (expanded: boolean) => void;
}
describe.each(SHELLS)("%s ItemGroup", (shell) => {
  const setup = (initial: GroupCase) => {
    const m =
      shell === "react"
        ? react(
            (p: GroupCase) => (
              <ItemGroup
                title="Needs you"
                level={4}
                data-id="group"
                itemKey={(it) => it}
                item={(it, i) => (
                  <>
                    <span>{it}</span>
                    <button type="button" data-row={i}>
                      Open {it}
                    </button>
                  </>
                )}
                {...p}
              />
            ),
            initial,
          )
        : svelte(ListsItemGroup, initial);
    const root = () => m.el.querySelector<HTMLElement>('[data-id="group"]')!;
    const shown = () =>
      [...root().querySelectorAll('[data-part="item"]')].map((li) => li.querySelector("span")!.textContent);
    const more = () => root().querySelector<HTMLButtonElement>('[data-part="more"]');
    return { ...m, root, shown, more };
  };
  const five = ["a", "b", "c", "d", "e"];

  it("a heading at the level asked for, with the count; three items and a button for the rest", () => {
    const { root, shown, more } = setup({ items: five });
    const heading = root().querySelector("h4")!;
    expect(heading.querySelector('[data-part="title"]')!.textContent).toBe("Needs you");
    expect(heading.querySelector('[data-part="count"]')!.textContent).toBe("5");
    expect(shown()).toEqual(["a", "b", "c"]);
    expect(more()!.textContent!.trim()).toBe("Show 2 more");
    expect(more()!.getAttribute("aria-expanded")).toBe("false");
    const list = root().querySelector("ul")!;
    expect(more()!.getAttribute("aria-controls")).toBe(list.id);
    expect(list.getAttribute("aria-labelledby")).toBe(heading.id);
  });
  it("unfolding shows the rest and moves focus to the first item revealed; folding keeps focus on the button", async () => {
    const { root, shown, more } = setup({ items: five });
    more()!.focus();
    click(more()!);
    await settle();
    expect(shown()).toEqual(five);
    expect(more()!.textContent!.trim()).toBe("Show fewer");
    expect(more()!.getAttribute("aria-expanded")).toBe("true");
    const items = root().querySelectorAll('[data-part="item"]');
    expect(document.activeElement).toBe(items[3]);
    // the button follows the new items in reading order
    expect(items[4].compareDocumentPosition(more()!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    more()!.focus();
    click(more()!);
    await settle();
    expect(shown()).toEqual(["a", "b", "c"]);
    expect(document.activeElement).toBe(more());
  });
  it("the count can be the server's; the button counts only what it has", () => {
    const { root, more } = setup({ items: five, count: 25, limit: 4 });
    expect(root().querySelector('[data-part="count"]')!.textContent).toBe("25");
    expect(more()!.textContent!.trim()).toBe("Show 1 more");
  });
  it("at or under the limit there is no button", () => {
    const { shown, more } = setup({ items: ["a", "b", "c"] });
    expect(shown()).toEqual(["a", "b", "c"]);
    expect(more()).toBeNull();
  });
  it("empty: the group says so in one line, with no list and no button", () => {
    const { root, more } = setup({ items: [], empty: "Nothing waiting." });
    expect(root().querySelector('[data-part="empty"]')!.textContent).toBe("Nothing waiting.");
    expect(root().querySelector("ul")).toBeNull();
    expect(more()).toBeNull();
    expect(root().querySelector('[data-part="count"]')!.textContent).toBe("0");
  });
  it("controlled: follows `expanded`, and reports the reader's wish", () => {
    const onExpandedChange = vi.fn();
    const { shown, more, set } = setup({ items: five, expanded: true, onExpandedChange });
    expect(shown()).toEqual(five);
    set({ expanded: false });
    expect(shown()).toEqual(["a", "b", "c"]);
    click(more()!);
    expect(onExpandedChange).toHaveBeenLastCalledWith(true);
  });
});

describe("react ItemGroup, strictly controlled", () => {
  it("a refused change leaves it folded and focus where it was", async () => {
    function Host() {
      const [expanded] = useState(false);
      return <ItemGroup title="Needs you" items={["a", "b", "c", "d"]} item={(it) => it} expanded={expanded} />;
    }
    const { el } = react(() => <Host />);
    const more = el.querySelector<HTMLButtonElement>('[data-part="more"]')!;
    more.focus();
    click(more);
    await settle();
    expect(el.querySelectorAll('[data-part="item"]')).toHaveLength(3);
    expect(document.activeElement).toBe(more);
  });
});
describe("svelte ItemGroup, bound", () => {
  it("a function binding can refuse the change", async () => {
    const { el } = svelte(ListsItemGroupBound, { allow: false });
    click(el.querySelector('[data-part="more"]')!);
    await tick();
    expect(el.querySelector("output")!.textContent).toBe("closed");
    expect(el.querySelectorAll('[data-part="item"]')).toHaveLength(3);
  });
  it("and a binding that allows it unfolds", async () => {
    const { el } = svelte(ListsItemGroupBound, { allow: true });
    click(el.querySelector('[data-part="more"]')!);
    await tick();
    expect(el.querySelector("output")!.textContent).toBe("open");
    expect(el.querySelectorAll('[data-part="item"]')).toHaveLength(5);
  });
});

// ── UsageList ────────────────────────────────────────────────────────────────────────────────────────────────────
describe("UsageList", () => {
  it("is the same table in both shells", () => {
    const props = {
      label: "Usage",
      columns: ["Runs"],
      rows: [{ name: "builder", values: ["42"], share: 0.5, status: "running" as const }],
    };
    const a = react(() => <UsageList {...props} />).el.innerHTML;
    // Svelte writes the SVG namespace out; React leaves it to the parser
    const b = svelte(SvelteUsageList, props)
      .el.innerHTML.replace(/<!---->/g, "")
      .replace(/ xmlns="http:\/\/www\.w3\.org\/2000\/svg"/g, "");
    expect(b).toBe(a);
    expect(a).toContain("<table");
  });
});

// ── CopyButton ───────────────────────────────────────────────────────────────────────────────────────────────────
describe.each(SHELLS)("%s CopyButton", (shell) => {
  let writeText: ReturnType<typeof vi.fn>;
  beforeEach(() => {
    writeText = vi.fn(() => Promise.resolve());
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    cleanups.push(() => delete (navigator as { clipboard?: unknown }).clipboard);
  });
  const setup = (props: { text: string; label?: string; size?: "sm" | "icon-sm" }) => {
    const m = shell === "react" ? react(() => <CopyButton {...props} />) : svelte(SvelteCopyButton, props);
    const button = m.el.querySelector("button")!;
    const live = m.el.querySelector('[aria-live="polite"]')!;
    return { button, live };
  };
  it("copies, says Copied with the done glyph and announces it, then is ready again after the delay", async () => {
    vi.useFakeTimers();
    const { button, live } = setup({ text: "git switch main" });
    expect(button.textContent).toBe("Copy");
    expect(live.textContent).toBe("");
    click(button);
    await settle();
    expect(writeText).toHaveBeenCalledWith("git switch main");
    expect(button.textContent).toBe("Copied");
    expect(button.querySelector("svg")!.getAttribute("class")).toContain("text-ok");
    expect(live.textContent).toBe("Copied");
    act(() => vi.advanceTimersByTime(COPY_CONFIRM_MS));
    flushSync();
    expect(button.textContent).toBe("Copy");
    expect(live.textContent).toBe("");
  });
  it("a failure says so with the failed glyph and stays until the next press", async () => {
    vi.useFakeTimers();
    writeText.mockImplementation(() => Promise.reject(new Error("denied")));
    const { button, live } = setup({ text: "x" });
    click(button);
    await settle();
    expect(button.textContent).toBe("Copy failed");
    expect(button.querySelector("svg")!.getAttribute("class")).toContain("text-fail");
    expect(live.textContent).toBe("Copy failed");
    act(() => vi.advanceTimersByTime(COPY_CONFIRM_MS * 5));
    flushSync();
    expect(button.textContent).toBe("Copy failed");
    writeText.mockImplementation(() => Promise.resolve());
    click(button);
    await settle();
    expect(button.textContent).toBe("Copied");
  });
  it("square sizes show only the glyph and carry the words as the accessible name", async () => {
    const { button } = setup({ text: "id", label: "Copy the id", size: "icon-sm" });
    expect(button.getAttribute("aria-label")).toBe("Copy the id");
    expect(button.textContent).toBe("");
    click(button);
    await settle();
    expect(button.getAttribute("aria-label")).toBe("Copied");
  });
});
