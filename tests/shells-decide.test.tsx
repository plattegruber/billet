// @vitest-environment jsdom
// Segmented past its cells and a Textarea with commands, mounted in both frameworks with the same expectations.
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { flushSync, mount, unmount } from "svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { SegmentedOption } from "../src/core/ui/segmented";
import { Segmented, type SegmentedProps } from "../src/react/segmented";
import { Textarea, type TextareaProps } from "../src/react/textarea";
import FormsSegmented from "./fixtures/FormsSegmented.svelte";
import { reactive } from "./fixtures/props.svelte";
import TextareaHost from "./fixtures/TextareaHost.svelte";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const SHELLS = ["react", "svelte"] as const;
const cleanups: (() => void)[] = [];
afterEach(() => {
  cleanups.splice(0).forEach((fn) => fn());
  document.body.innerHTML = "";
});
const host = () => document.body.appendChild(document.createElement("div"));

function react<P extends object>(view: (props: P) => ReactNode, initial: P) {
  const el = host();
  let props = initial;
  let root!: Root;
  act(() => {
    root = createRoot(el);
    root.render(view(props));
  });
  cleanups.push(() => act(() => root.unmount()));
  return {
    el,
    set(next: Partial<P>) {
      props = { ...props, ...next };
      act(() => root.render(view(props)));
    },
  };
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function svelte<P extends object>(component: any, initial: P) {
  const el = host();
  const props = reactive(initial);
  const instance = mount(component, { target: el, props });
  flushSync();
  cleanups.push(() => unmount(instance));
  return {
    el,
    set(next: Partial<P>) {
      Object.assign(props, next);
      flushSync();
    },
  };
}
const tokens = (el: Element | null) => (el?.getAttribute("class") ?? "").split(/\s+/);

/* ── Segmented with max ── */

const VIEWS: SegmentedOption[] = [
  { value: "needs", label: "Needs you", count: "25" },
  { value: "running", label: "Running", count: "3" },
  { value: "queued", label: "Queued" },
  { value: "failed", label: "Failed", count: "2" },
  { value: "archive", label: "Archive" },
];

describe.each(SHELLS)("%s Segmented with max", (shell) => {
  type Props = Partial<SegmentedProps>;
  const setup = (props: Props = {}) => {
    const all = { label: "Queue", name: "view", options: VIEWS, max: 3, ...props };
    const mounted =
      shell === "react"
        ? react(
            (p: typeof all) => (
              <form>
                <Segmented {...p} />
              </form>
            ),
            all,
          )
        : svelte(FormsSegmented, all);
    const form = mounted.el.querySelector("form")!;
    const radio = (value: string) => form.querySelector<HTMLInputElement>(`input[value="${value}"]`)!;
    const select = () => form.querySelector("select")!;
    const more = () => form.querySelector<HTMLElement>("[data-part=more]")!;
    const pick = (value: string) => {
      act(() => {
        select().value = value;
        select().dispatchEvent(new Event("change", { bubbles: true }));
      });
      flushSync();
    };
    const click = (el: HTMLElement) => {
      act(() => el.click());
      flushSync();
    };
    return { ...mounted, form, radio, select, more, pick, click };
  };

  it("draws max cells, then a last cell that is a native select: More, then the rest", () => {
    const { form, select, more } = setup({ defaultValue: "needs" });
    expect([...form.querySelectorAll<HTMLInputElement>("input[type=radio]")].map((r) => r.value)).toEqual([
      "needs",
      "running",
      "queued",
    ]);
    // the last cell is a label like the others, so it is the last of them
    expect(more().tagName).toBe("LABEL");
    expect(form.querySelector("fieldset")!.lastElementChild).toBe(more());
    expect(select().getAttribute("aria-label")).toBe("More");
    expect([...select().options].map((o) => [o.value, o.textContent, o.disabled])).toEqual([
      ["", "More", true],
      ["failed", "Failed · 2", false],
      ["archive", "Archive", false],
    ]);
    expect(select().value).toBe("");
    expect(more().hasAttribute("data-checked")).toBe(false);
    // what is seen is the word; the select itself is what is read
    expect(more().querySelector("[aria-hidden=true]")!.textContent!.trim()).toBe("More");
  });

  it("shows a count in tabular figures in a box of its own", () => {
    const { radio } = setup();
    const count = radio("needs").closest("label")!.querySelector("[data-part=count]")!;
    expect(count.textContent).toBe("· 25");
    expect(tokens(count)).toEqual(expect.arrayContaining(["num", "min-w-[4ch]"]));
    expect(radio("queued").closest("label")!.querySelector("[data-part=count]")).toBeNull();
  });

  it("a choice under More is drawn chosen, named, sent with the form and reported; a radio takes it back", () => {
    const onChange = vi.fn();
    const { form, radio, select, more, pick, click } = setup({ defaultValue: "needs", onChange });
    expect(new FormData(form).getAll("view")).toEqual(["needs"]);
    pick("failed");
    expect(onChange.mock.calls).toEqual([["failed"]]);
    expect(more().hasAttribute("data-checked")).toBe(true);
    expect(tokens(more())).toContain("bg-ink");
    expect(more().querySelector("[aria-hidden=true]")!.textContent!.replace(/\s+/g, " ").trim()).toBe("Failed· 2");
    expect([...form.querySelectorAll<HTMLInputElement>("input[type=radio]")].some((r) => r.checked)).toBe(false);
    expect(select().value).toBe("failed");
    expect(new FormData(form).getAll("view")).toEqual(["failed"]);
    click(radio("running"));
    expect(onChange.mock.calls.at(-1)).toEqual(["running"]);
    expect(radio("running").checked).toBe(true);
    expect(select().value).toBe("");
    expect(more().hasAttribute("data-checked")).toBe(false);
    expect(new FormData(form).getAll("view")).toEqual(["running"]);
  });

  it("controlled: a value under More is shown there", () => {
    const { select, more, set } = setup({ value: "archive" });
    expect(select().value).toBe("archive");
    expect(more().hasAttribute("data-checked")).toBe(true);
    set({ value: "needs" });
    expect(select().value).toBe("");
  });

  it("a form reset goes back to defaultValue, under More too", () => {
    const { form, select, radio, pick } = setup({ defaultValue: "archive" });
    expect(select().value).toBe("archive");
    act(() => radio("queued").click());
    flushSync();
    act(() => form.reset());
    flushSync();
    expect(select().value).toBe("archive");
    expect(radio("queued").checked).toBe(false);
    pick("failed");
    expect(select().value).toBe("failed");
  });

  it("without more options than max draws no More, as before", () => {
    const { form } = setup({ max: 5 });
    expect(form.querySelector("select")).toBeNull();
    expect(form.querySelector("[data-part=more]")).toBeNull();
  });
});

describe("Segmented with max: the same cells in both shells", () => {
  it("draws the same markup", () => {
    const props = { label: "Queue", name: "view", options: VIEWS, max: 3, defaultValue: "failed" };
    const r = react((p: typeof props) => <Segmented {...p} />, props);
    const s = svelte(FormsSegmented, props);
    // element for element: tags, attributes in any order, and the words
    const shape = (node: Node): string => {
      if (node.nodeType === Node.TEXT_NODE) return (node.textContent ?? "").trim();
      if (!(node instanceof Element)) return "";
      const attrs = [...node.attributes].map((a) => `${a.name}=${a.value}`).sort();
      return `<${node.localName} ${attrs.join(" ")}>${[...node.childNodes].map(shape).join("")}</>`;
    };
    expect(shape(s.el.querySelector("fieldset")!)).toBe(shape(r.el.querySelector("fieldset")!));
  });
});

/* ── Textarea with commands ── */

describe.each(SHELLS)("%s Textarea with commands", (shell) => {
  const COMMANDS = [
    { id: "retry", label: "retry" },
    { id: "plan", label: "plan" },
  ];
  const setup = (props: Partial<TextareaProps> = {}) => {
    const all = { "aria-label": "Notes", commands: COMMANDS, ...props };
    const mounted =
      shell === "react"
        ? react(
            (p: typeof all) => (
              <form>
                <Textarea {...p} />
              </form>
            ),
            all,
          )
        : svelte(TextareaHost, all);
    return { ...mounted, box: mounted.el.querySelector("textarea")! };
  };
  const type = (box: HTMLTextAreaElement, text: string) => {
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(box, box.value + text);
      box.setSelectionRange(box.value.length, box.value.length);
      box.dispatchEvent(new InputEvent("input", { bubbles: true }));
    });
    flushSync();
  };
  const key = (box: HTMLTextAreaElement, name: string) => {
    let event!: KeyboardEvent;
    act(() => {
      event = new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true });
      box.dispatchEvent(event);
    });
    flushSync();
    return event;
  };

  it("stands in an anchor with the list above it, and Enter or Tab takes a command", () => {
    const onCommand = vi.fn();
    const { el, box } = setup({ onCommand });
    expect(tokens(box.parentElement)).toContain("relative");
    expect(box.getAttribute("aria-haspopup")).toBe("listbox");
    act(() => box.focus());
    type(box, "/");
    const list = el.querySelector("[role=listbox]")!;
    expect(box.getAttribute("aria-controls")).toBe(list.id);
    expect(el.querySelector("[role=status]")!.textContent).toBe("2 commands");
    expect(key(box, "ArrowDown").defaultPrevented).toBe(true);
    expect(key(box, "Tab").defaultPrevented).toBe(true);
    expect(box.value).toBe("/plan ");
    expect(onCommand.mock.calls).toEqual([["plan"]]);
    expect(el.querySelector("[role=listbox]")).toBeNull();
    expect(box.hasAttribute("aria-activedescendant")).toBe(false);
  });

  it("without commands it is the bare text area, as before", () => {
    const { el, box } = setup({ commands: undefined });
    expect(box.parentElement!.tagName).toBe("FORM");
    expect(box.hasAttribute("aria-autocomplete")).toBe(false);
    expect(el.querySelector("[data-part=commands]")).toBeNull();
  });
});
