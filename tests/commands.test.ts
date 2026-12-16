// @vitest-environment jsdom
// The command menu of a text box: the pure helpers, the list (read as VNodes) and the controller (run in a page),
// with a composer on the same box: Enter that takes a command never also sends.
import { afterEach, describe, expect, it, vi } from "vitest";
import { attachComposer } from "../src/core/chat/chat-composer";
import {
  applyCommand,
  attachCommands,
  commandBoxAttrs,
  commandList,
  commandOptionId,
  COMMANDS_CLOSED,
  commandToken,
  filterCommands,
  type CommandMenu,
  type SlashCommand,
} from "../src/core/ui/commands";
import { toHtml, type VChild, type VNode } from "../src/core/vnode";

const RETRY: SlashCommand = { id: "retry", label: "retry", detail: "Send the last message again" };
const PLAN: SlashCommand = { id: "plan", label: "plan", detail: "Ask for a plan" };
const STOP: SlashCommand = { id: "stop", label: "stop" };
const REVIEW: SlashCommand = { id: "review", label: "review" };
const COMMANDS = [RETRY, PLAN, STOP, REVIEW];

describe("commandToken", () => {
  it("finds a '/' at the start of the text or after whitespace, up to the caret", () => {
    expect(commandToken("/", 1)).toEqual({ start: 0, end: 1, query: "" });
    expect(commandToken("/re", 3)).toEqual({ start: 0, end: 3, query: "re" });
    expect(commandToken("run /pl now", 7)).toEqual({ start: 4, end: 7, query: "pl" });
    expect(commandToken("one\n/st", 7)).toEqual({ start: 4, end: 7, query: "st" });
    expect(commandToken("a\t/x", 4)).toEqual({ start: 2, end: 4, query: "x" });
  });

  it("ends the token at the end of the word the caret is in: that is what a command replaces", () => {
    expect(commandToken("/retry later", 3)).toEqual({ start: 0, end: 6, query: "re" });
  });

  it("is nothing inside a word, a path or an address, after a space, or before the '/'", () => {
    expect(commandToken("a/b", 3)).toBeNull();
    expect(commandToken("https://x.example/a", 19)).toBeNull();
    expect(commandToken("src/app.ts", 5)).toBeNull();
    expect(commandToken("/retry now", 10)).toBeNull();
    expect(commandToken("/retry ", 7)).toBeNull();
    expect(commandToken("x /re", 2)).toBeNull();
    expect(commandToken("", 0)).toBeNull();
    expect(commandToken("plain", 5)).toBeNull();
  });

  it("reads a caret out of range as the nearest end, and survives what is not text", () => {
    expect(commandToken("/re", 99)).toEqual({ start: 0, end: 3, query: "re" });
    expect(commandToken("/re", -4)).toBeNull();
    expect(commandToken("/re", Number.NaN)).toEqual({ start: 0, end: 3, query: "re" });
    expect(commandToken(undefined as unknown as string, 0)).toBeNull();
  });
});

describe("filterCommands", () => {
  it("lists every command for nothing typed, in the order given", () => {
    expect(filterCommands(COMMANDS, "")).toEqual(COMMANDS);
  });

  it("puts the labels that start with what was typed first, then those that contain it, case aside", () => {
    expect(filterCommands(COMMANDS, "re")).toEqual([RETRY, REVIEW]);
    expect(filterCommands(COMMANDS, "P")).toEqual([PLAN, STOP]);
    expect(filterCommands(COMMANDS, "o")).toEqual([STOP]);
    expect(filterCommands(COMMANDS, "e")).toEqual([RETRY, REVIEW]);
    expect(filterCommands([STOP, REVIEW, RETRY], "r")).toEqual([REVIEW, RETRY]);
    expect(filterCommands([STOP, PLAN, RETRY], "t")).toEqual([STOP, RETRY]);
    expect(filterCommands(COMMANDS, "zz")).toEqual([]);
  });

  it("lists an id once and skips what cannot be listed", () => {
    const twice = { id: "retry", label: "rerun" };
    const broken = [null, { id: 3, label: "x" }, { id: "blank", label: " " }] as unknown as SlashCommand[];
    expect(filterCommands([RETRY, twice, ...broken, PLAN], "")).toEqual([RETRY, PLAN]);
    expect(filterCommands(undefined as unknown as SlashCommand[], "")).toEqual([]);
  });
});

describe("applyCommand", () => {
  it("writes '/label ' in place of the word and puts the caret after the space", () => {
    expect(applyCommand("/re", { start: 0, end: 3, query: "re" }, "retry")).toEqual({ text: "/retry ", caret: 7 });
    expect(applyCommand("run /pl", { start: 4, end: 7, query: "pl" }, "plan")).toEqual({
      text: "run /plan ",
      caret: 10,
    });
  });

  it("uses a space that is there already, and keeps what follows", () => {
    expect(applyCommand("/re now", { start: 0, end: 3, query: "re" }, "retry")).toEqual({
      text: "/retry now",
      caret: 7,
    });
    expect(applyCommand("/re\nnext", { start: 0, end: 3, query: "re" }, "retry")).toEqual({
      text: "/retry \nnext",
      caret: 7,
    });
  });
});

/* ── the list ── */

function all(root: VChild, test: (node: VNode) => boolean, out: VNode[] = []): VNode[] {
  if (typeof root === "string") return out;
  if (test(root)) out.push(root);
  for (const child of root.children) all(child, test, out);
  return out;
}
const text = (node: VChild): string => (typeof node === "string" ? node : node.children.map(text).join(""));

describe("commandList and commandBoxAttrs", () => {
  const open: CommandMenu = { open: true, matches: [RETRY, PLAN], active: 1 };

  it("draws a named listbox of options, the active one selected, each carrying its command", () => {
    const view = commandList({ id: "cmd", menu: open });
    const [list] = all(view, (node) => node.attrs.role === "listbox");
    expect(list.attrs).toMatchObject({ id: "cmd", "aria-label": "Commands", "data-part": "list" });
    const options = all(list, (node) => node.attrs.role === "option");
    expect(options.map((o) => [o.attrs.id, o.attrs["aria-selected"], o.attrs["data-command"]])).toEqual([
      ["cmd-0", "false", "retry"],
      ["cmd-1", "true", "plan"],
    ]);
    expect(options.map((o) => text(all(o, (n) => n.attrs["data-part"] === "label")[0]))).toEqual(["/retry", "/plan"]);
    expect(text(all(options[0], (n) => n.attrs["data-part"] === "detail")[0])).toBe(RETRY.detail);
    // the selected one is inverted: the whole row changes, not a colour alone
    expect(String(options[1].attrs.class)).toContain("aria-selected:bg-ink");
  });

  it("says how many are listed, and keeps the status in the page while closed so it can speak when it opens", () => {
    const status = (menu: CommandMenu) => all(commandList({ id: "cmd", menu }), (n) => n.attrs.role === "status");
    expect(status(open).map(text)).toEqual(["2 commands"]);
    expect(status({ ...open, matches: [RETRY], active: 0 }).map(text)).toEqual(["1 command"]);
    expect(status(COMMANDS_CLOSED).map(text)).toEqual([""]);
    expect(all(commandList({ id: "cmd", menu: COMMANDS_CLOSED }), (n) => n.attrs.role === "listbox")).toEqual([]);
  });

  it("writes out marks that reorder letters in a label or a detail", () => {
    const flip = "‮";
    const html = toHtml(
      commandList({ id: "c", menu: { ...open, matches: [{ id: "x", label: `a${flip}`, detail: flip }] } }),
    );
    expect(html).not.toContain(flip);
  });

  it("points the box at the list and the active option only while it is open", () => {
    expect(commandBoxAttrs(open, "cmd")).toEqual({
      "aria-autocomplete": "list",
      "aria-haspopup": "listbox",
      "aria-controls": "cmd",
      "aria-activedescendant": commandOptionId("cmd", 1),
    });
    expect(commandBoxAttrs(COMMANDS_CLOSED, "cmd")).toEqual({
      "aria-autocomplete": "list",
      "aria-haspopup": "listbox",
      "aria-controls": undefined,
      "aria-activedescendant": undefined,
    });
  });
});

/* ── the controller ── */

describe("attachCommands", () => {
  const disposers: (() => void)[] = [];
  afterEach(() => {
    disposers.splice(0).forEach((off) => off());
    document.body.innerHTML = "";
  });

  /** A box with a list beside it, drawn again from every report, as a shell does. */
  function setup(commands: SlashCommand[] = COMMANDS, { composer = false } = {}) {
    const root = document.body.appendChild(document.createElement("div"));
    const list = root.appendChild(document.createElement("div"));
    const box = root.appendChild(document.createElement("textarea"));
    const menus: CommandMenu[] = [];
    const onCommand = vi.fn();
    const onSubmit = vi.fn();
    const handlers = {
      commands: () => commands,
      listId: "cmd",
      onMenu: (menu: CommandMenu) => {
        menus.push(menu);
        list.innerHTML = toHtml(commandList({ id: "cmd", menu }));
      },
      onCommand,
    };
    disposers.push(attachCommands(box, handlers));
    if (composer) disposers.push(attachComposer(box, { onSubmit }));
    box.focus();
    const last = () => menus[menus.length - 1] ?? COMMANDS_CLOSED;
    return { root, box, list, menus, last, onCommand, onSubmit, handlers };
  }
  const type = (box: HTMLTextAreaElement, text: string) => {
    box.value += text;
    box.setSelectionRange(box.value.length, box.value.length);
    box.dispatchEvent(new InputEvent("input", { bubbles: true }));
  };
  const key = (box: HTMLTextAreaElement, name: string, more: KeyboardEventInit = {}) => {
    const event = new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true, ...more });
    box.dispatchEvent(event);
    return event;
  };

  it("opens on '/', narrows as the reader types, and closes when nothing matches or the word ends", () => {
    const { box, last } = setup();
    type(box, "/");
    expect(last()).toEqual({ open: true, matches: COMMANDS, active: 0 });
    type(box, "re");
    expect(last().matches).toEqual([RETRY, REVIEW]);
    type(box, "zz");
    expect(last()).toEqual(COMMANDS_CLOSED);
    box.value = "/re";
    type(box, " ");
    expect(last().open).toBe(false);
  });

  it("does not open in the middle of a word or a path", () => {
    const { box, menus } = setup();
    type(box, "src/");
    type(box, "a");
    expect(menus.every((menu) => !menu.open)).toBe(true);
  });

  it("ArrowDown and ArrowUp move through the list and wrap; the keys are the menu's alone", () => {
    const { box, last } = setup();
    const outside = vi.fn();
    document.body.addEventListener("keydown", outside);
    type(box, "/");
    expect(key(box, "ArrowDown").defaultPrevented).toBe(true);
    expect(last().active).toBe(1);
    key(box, "ArrowUp");
    key(box, "ArrowUp");
    expect(last().active).toBe(COMMANDS.length - 1);
    key(box, "ArrowDown");
    expect(last().active).toBe(0);
    expect(outside).not.toHaveBeenCalled();
    document.body.removeEventListener("keydown", outside);
  });

  it("Enter takes the active command: '/label ' in the box, the caret after it, onCommand, closed", () => {
    const { box, last, onCommand } = setup();
    const heard = vi.fn();
    box.addEventListener("input", () => heard(box.value));
    type(box, "Please /p");
    key(box, "ArrowDown");
    expect(last().matches[last().active]).toBe(STOP);
    expect(key(box, "Enter").defaultPrevented).toBe(true);
    expect(box.value).toBe("Please /stop ");
    expect(box.selectionStart).toBe(13);
    expect(onCommand.mock.calls).toEqual([["stop"]]);
    expect(last()).toEqual(COMMANDS_CLOSED);
    // written as typing writes it: whoever holds the text hears of it
    expect(heard).toHaveBeenLastCalledWith("Please /stop ");
  });

  it("Tab takes it too, and does not move focus; Shift+Tab is left to the browser", () => {
    const { box, onCommand } = setup();
    type(box, "/pl");
    expect(key(box, "Tab", { shiftKey: true }).defaultPrevented).toBe(false);
    expect(key(box, "Tab").defaultPrevented).toBe(true);
    expect(box.value).toBe("/plan ");
    expect(onCommand.mock.calls).toEqual([["plan"]]);
  });

  it("Escape closes the list and keeps the text; it opens again only when the reader types", () => {
    const { box, last, onCommand } = setup();
    const outside = vi.fn();
    document.body.addEventListener("keydown", outside);
    type(box, "/re");
    expect(key(box, "Escape").defaultPrevented).toBe(true);
    expect(outside).not.toHaveBeenCalled();
    expect(last()).toEqual(COMMANDS_CLOSED);
    expect(box.value).toBe("/re");
    // moving the caret does not bring it back
    box.dispatchEvent(new KeyboardEvent("keyup", { key: "ArrowLeft", bubbles: true }));
    box.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(last().open).toBe(false);
    // and a closed list leaves every key alone: Escape may close a dialog, Enter may send
    expect(key(box, "Escape").defaultPrevented).toBe(false);
    expect(key(box, "Enter").defaultPrevented).toBe(false);
    type(box, "t");
    expect(last()).toEqual({ open: true, matches: [RETRY], active: 0 });
    expect(onCommand).not.toHaveBeenCalled();
    document.body.removeEventListener("keydown", outside);
  });

  it("with a composer on the same box: Enter takes the command and does not send; once closed, Enter sends", () => {
    const { box, onSubmit, onCommand } = setup(COMMANDS, { composer: true });
    type(box, "/re");
    key(box, "Enter");
    expect(onCommand.mock.calls).toEqual([["retry"]]);
    expect(onSubmit).not.toHaveBeenCalled();
    type(box, "now");
    key(box, "Enter");
    expect(onSubmit.mock.calls).toEqual([["/retry now"]]);
  });

  it("a press on an option takes it, without taking focus from the box", () => {
    const { box, list, onCommand } = setup();
    type(box, "/");
    const option = list.querySelector<HTMLElement>('[data-command="plan"] [data-part=label]')!;
    const down = new MouseEvent("mousedown", { bubbles: true, cancelable: true });
    option.dispatchEvent(down);
    expect(down.defaultPrevented).toBe(true);
    option.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(box.value).toBe("/plan ");
    expect(onCommand.mock.calls).toEqual([["plan"]]);
    expect(document.activeElement).toBe(box);
  });

  it("leaves presses elsewhere on the page alone", () => {
    const { box, onCommand } = setup();
    type(box, "/");
    const other = document.body.appendChild(document.createElement("button"));
    other.setAttribute("data-command", "plan");
    const down = new MouseEvent("mousedown", { bubbles: true, cancelable: true });
    other.dispatchEvent(down);
    other.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(down.defaultPrevented).toBe(false);
    expect(onCommand).not.toHaveBeenCalled();
  });

  it("keeps the same option active while it is still listed as the reader narrows", () => {
    const { box, last } = setup();
    type(box, "/");
    key(box, "ArrowDown");
    key(box, "ArrowDown");
    key(box, "ArrowDown");
    expect(last().matches[last().active]).toBe(REVIEW);
    type(box, "r");
    expect(last().matches[last().active]).toBe(REVIEW);
  });

  it("closes when the box loses focus, and reads the commands when something happens", () => {
    const { box, last, handlers } = setup([]);
    type(box, "/");
    expect(last().open).toBe(false);
    handlers.commands = () => [STOP];
    type(box, "s");
    expect(last().matches).toEqual([STOP]);
    box.blur();
    expect(last()).toEqual(COMMANDS_CLOSED);
  });

  it("an input method composing keeps its keys", () => {
    const { box } = setup();
    type(box, "/");
    expect(key(box, "Enter", { isComposing: true }).defaultPrevented).toBe(false);
  });

  it("leaves nothing behind", () => {
    const root = document.body.appendChild(document.createElement("div"));
    const box = root.appendChild(document.createElement("textarea"));
    const onMenu = vi.fn();
    const off = attachCommands(box, { commands: () => COMMANDS, listId: "x", onMenu });
    off();
    box.focus();
    type(box, "/");
    expect(onMenu).not.toHaveBeenCalled();
  });
});
