// @vitest-environment jsdom
// The composer: what its one button is, which key sends, and what happens to the text. Controllers run in a page.
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  attachComposer,
  attachComposerButton,
  CHAT_COMPOSER,
  composerEnterKey,
  composerHint,
  composerLabel,
  composerState,
  fitComposer,
  isAppleKeyboard,
  isCoarsePointer,
  restoredDraft,
  sendComposer,
  sendsOnEnter,
  setComposerText,
  shouldIgnoreSend,
  shouldIgnoreStop,
  STOP_GUARD_MS,
  type ComposerHandlers,
  type ComposerSubmitOn,
} from "../src/core/chat/chat-composer";
import { STATUSES } from "../src/core/status";
import { ICONS } from "../src/core/ui/icon";

const disposers: (() => void)[] = [];
afterEach(() => {
  disposers.splice(0).forEach((off) => off());
  document.body.innerHTML = "";
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** A page whose main pointer is, or is not, a finger. */
const pointer = (coarse: boolean) =>
  vi.stubGlobal("matchMedia", (query: string) => ({ matches: coarse && query === "(pointer: coarse)" }));

describe("composerState", () => {
  it("is Send, and primary, while the agent is idle and nothing waits on the reader", () => {
    expect(composerState({ turn: "idle" })).toEqual({
      action: "send",
      variant: "primary",
      submit: true,
      disabled: false,
      label: "Send",
      icon: "send",
    });
    expect(composerState({ turn: "idle", questions: 0 })).toMatchObject({ action: "send", variant: "primary" });
  });

  it("stays Send after a failed turn: the reader can try again", () => {
    expect(composerState({ turn: "failed" })).toMatchObject({ action: "send", variant: "primary", submit: true });
  });

  it("gives up the primary while a question is open, and still sends", () => {
    expect(composerState({ turn: "idle", questions: 1 })).toMatchObject({
      action: "send",
      variant: "secondary",
      submit: true,
    });
    expect(composerState({ turn: "failed", questions: 3 })).toMatchObject({ action: "send", variant: "secondary" });
  });

  it("is Stop while a turn runs, never primary, and nothing can be sent", () => {
    for (const questions of [0, 2])
      expect(composerState({ turn: "running", questions })).toEqual({
        action: "stop",
        variant: "secondary",
        submit: false,
        disabled: false,
        label: "Stop",
        icon: "stop",
      });
  });

  it("without a way to stop, stays Send while a turn runs: secondary, and it does nothing", () => {
    for (const questions of [0, 2])
      expect(composerState({ turn: "running", questions, stop: false })).toEqual({
        action: "send",
        variant: "secondary",
        submit: false,
        disabled: true,
        label: "Send",
        icon: "send",
      });
    // only the running turn is different: idle, failed and waiting on a question read as before
    for (const turn of STATUSES.filter((status) => status !== "running"))
      for (const questions of [0, 1])
        expect(composerState({ turn, questions, stop: false })).toEqual(composerState({ turn, questions }));
  });

  it("answers for every status with an icon that exists", () => {
    for (const turn of STATUSES) {
      const state = composerState({ turn });
      expect(ICONS[state.icon]).toBeTypeOf("string");
      expect(state.action === "stop").toBe(turn === "running");
      expect(state.submit).toBe(turn !== "running");
      expect(state.disabled).toBe(false);
    }
  });
});

describe("CHAT_COMPOSER", () => {
  const names = (value: string) => value.split(/\s+/);

  it("draws the button as a plate of the given variant, 36 px tall and 44 px under a finger", () => {
    const primary = names(CHAT_COMPOSER.action("primary"));
    expect(primary).toEqual(expect.arrayContaining(["bg-signal", "h-9", "pointer-coarse:min-h-11", "shrink-0"]));
    const secondary = names(CHAT_COMPOSER.action("secondary"));
    expect(secondary).not.toContain("bg-signal");
    expect(secondary).toEqual(expect.arrayContaining(["bg-surface", "h-9", "pointer-coarse:min-h-11"]));
    // "Send" and "Stop" take the same room, so the box does not move when the word changes
    expect(primary.filter((name) => name.startsWith("min-w-"))).toEqual(
      secondary.filter((name) => name.startsWith("min-w-")),
    );
    expect(primary.some((name) => name.startsWith("min-w-"))).toBe(true);
    // a button that does nothing now looks it, and takes no presses, without giving up focus
    expect(secondary).toEqual(
      expect.arrayContaining([
        "aria-disabled:opacity-45",
        "aria-disabled:shadow-none",
        "aria-disabled:pointer-events-none",
      ]),
    );
  });

  it("keeps the box and its addons on the last line of text, and makes the box 44 px under a finger", () => {
    expect(names(CHAT_COMPOSER.row)).toContain("items-end");
    expect(names(CHAT_COMPOSER.group)).toEqual(
      expect.arrayContaining(["items-end", "flex-1", "pointer-coarse:min-h-11"]),
    );
    // addons that leave the text too little room send it to a line of its own, never wider than the frame
    expect(names(CHAT_COMPOSER.group)).toContain("flex-wrap");
    expect(names(CHAT_COMPOSER.control)).toContain("min-w-[min(10rem,100%)]");
    expect(names(CHAT_COMPOSER.control)).not.toContain("min-w-0");
    // a bare, self-sizing text area: the group draws the frame
    expect(names(CHAT_COMPOSER.control)).toEqual(
      expect.arrayContaining(["field-sizing-content", "resize-none", "outline-none", "bg-transparent"]),
    );
    expect(CHAT_COMPOSER.root("mt-2")).toContain("mt-2");
    expect(names(CHAT_COMPOSER.hint)).toContain("text-ink-3");
  });
});

describe("which key sends", () => {
  const table: [ComposerSubmitOn | undefined, boolean, boolean][] = [
    [undefined, false, true],
    ["auto", false, true],
    ["auto", true, false],
    ["enter", false, true],
    ["enter", true, true],
    ["mod-enter", false, false],
    ["mod-enter", true, false],
  ];
  it.each(table)("submitOn %s, finger %s: Enter sends %s", (submitOn, coarse, sends) => {
    expect(sendsOnEnter(submitOn, coarse)).toBe(sends);
    expect(composerEnterKey(submitOn, coarse)).toBe(sends ? "send" : "enter");
  });

  it("composerHint says which key sends", () => {
    expect(composerHint("auto", false)).toBe("Enter sends. Shift+Enter adds a line.");
    expect(composerHint()).toBe("Enter sends. Shift+Enter adds a line.");
    expect(composerHint("enter", true)).toBe("Enter sends. Shift+Enter adds a line.");
    expect(composerHint("auto", true)).toBe("Enter adds a line. The button sends.");
    expect(composerHint("mod-enter", false)).toBe("Enter adds a line. Ctrl+Enter sends.");
    expect(composerHint("mod-enter", true)).toBe("Enter adds a line. Ctrl+Enter sends.");
    expect(composerHint("mod-enter", false, { apple: true })).toBe("Enter adds a line. ⌘+Enter sends.");
  });

  it("composerHint says the draft is kept while nothing can be sent", () => {
    const working = composerHint("auto", false, { submit: false });
    expect(working).toBe("The agent is working. Your message stays here until it is done.");
    expect(composerHint("mod-enter", true, { submit: false, apple: true })).toBe(working);
  });

  it("composerHint says the app's own words while it gives them, whatever else is true", () => {
    const own = "Recording · 0:12. Press Dictate to finish.";
    expect(composerHint("auto", false, { hint: own })).toBe(own);
    expect(composerHint("mod-enter", true, { submit: false, apple: true, hint: own })).toBe(own);
    // blank words are no words: the line says which key sends
    for (const hint of ["", "  ", undefined])
      expect(composerHint("auto", false, { submit: false, hint })).toBe(composerHint("auto", false, { submit: false }));
  });

  it("isCoarsePointer reads the page, and is false where there is none to read", () => {
    pointer(true);
    expect(isCoarsePointer()).toBe(true);
    pointer(false);
    expect(isCoarsePointer()).toBe(false);
    vi.stubGlobal("matchMedia", undefined);
    expect(isCoarsePointer()).toBe(false);
  });

  it("isAppleKeyboard reads the platform", () => {
    vi.stubGlobal("navigator", { platform: "MacIntel" });
    expect(isAppleKeyboard()).toBe(true);
    vi.stubGlobal("navigator", { platform: "Win32" });
    expect(isAppleKeyboard()).toBe(false);
    vi.stubGlobal("navigator", { platform: "Linux x86_64", userAgentData: { platform: "macOS" } });
    expect(isAppleKeyboard()).toBe(true);
    vi.stubGlobal("navigator", { platform: "iPhone" });
    expect(isAppleKeyboard()).toBe(true);
    vi.stubGlobal("navigator", undefined);
    expect(isAppleKeyboard()).toBe(false);
  });
});

describe("composerLabel", () => {
  it("names the box after the agent, or just says what it is for", () => {
    expect(composerLabel({ name: "Claude" })).toBe("Message Claude");
    expect(composerLabel()).toBe("Message");
    expect(composerLabel(null)).toBe("Message");
    expect(composerLabel({})).toBe("Message");
    expect(composerLabel({ name: "   " })).toBe("Message");
    expect(composerLabel({ name: 7 })).toBe("Message");
  });

  it("keeps the agent's own word to one short line, with direction marks written out", () => {
    expect(composerLabel({ name: "  Build\n  agent\t2 " })).toBe("Message Build agent 2");
    expect(composerLabel({ name: "Cl\u202Eaude" })).toBe("Message Cl<U+202E>aude");
    const long = composerLabel({ name: "x".repeat(41) });
    expect(long).toBe(`Message ${"x".repeat(40)}…`);
    expect(composerLabel({ name: "y".repeat(40) })).toBe(`Message ${"y".repeat(40)}`);
    // cut between characters, never inside one
    expect(composerLabel({ name: "😀".repeat(41) })).toBe(`Message ${"😀".repeat(40)}…`);
  });
});

describe("attachComposer", () => {
  const setup = (more: Partial<ComposerHandlers> = {}, value = "Rename the helper") => {
    const textarea = document.createElement("textarea");
    textarea.value = value;
    document.body.append(textarea);
    const onSubmit = vi.fn<(text: string) => void>();
    const handlers: ComposerHandlers = { onSubmit, ...more };
    const off = attachComposer(textarea, handlers);
    disposers.push(off);
    return { textarea, onSubmit, handlers, off };
  };
  /** Presses a key; tells whether the key's own effect (a new line) was cancelled. */
  const press = (el: Element, init: KeyboardEventInit & { keyCode?: number } = {}) => {
    const event = new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true, ...init });
    el.dispatchEvent(event);
    return event.defaultPrevented;
  };

  it("Enter sends the text once, adds no line, and leaves the value alone", () => {
    pointer(false);
    const { textarea, onSubmit } = setup();
    expect(press(textarea)).toBe(true);
    expect(onSubmit.mock.calls).toEqual([["Rename the helper"]]);
    expect(textarea.value).toBe("Rename the helper");
  });

  it("sends the text as written, with its line breaks and spaces", () => {
    pointer(false);
    const { textarea, onSubmit } = setup({}, "  first\n\n  second  ");
    press(textarea);
    expect(onSubmit.mock.calls).toEqual([["  first\n\n  second  "]]);
  });

  it("Shift+Enter and Alt+Enter never send: the key is left to the browser", () => {
    pointer(false);
    const { textarea, onSubmit } = setup();
    expect(press(textarea, { shiftKey: true })).toBe(false);
    expect(press(textarea, { altKey: true })).toBe(false);
    expect(press(textarea, { shiftKey: true, ctrlKey: true })).toBe(false);
    expect(press(textarea, { altKey: true, metaKey: true })).toBe(false);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it.each<ComposerSubmitOn | undefined>([undefined, "auto", "enter", "mod-enter"])(
    "Ctrl+Enter and ⌘+Enter send with submitOn %s, with a mouse or a finger",
    (submitOn) => {
      for (const coarse of [false, true]) {
        pointer(coarse);
        const { textarea, onSubmit } = setup({ submitOn });
        expect(press(textarea, { ctrlKey: true })).toBe(true);
        expect(press(textarea, { metaKey: true })).toBe(true);
        expect(onSubmit.mock.calls).toEqual([["Rename the helper"], ["Rename the helper"]]);
      }
    },
  );

  it("never sends while an input method is composing, however that is reported", () => {
    pointer(false);
    const { textarea, onSubmit } = setup();
    expect(press(textarea, { isComposing: true })).toBe(false);
    expect(press(textarea, { keyCode: 229 })).toBe(false);
    expect(press(textarea, { isComposing: true, ctrlKey: true })).toBe(false);
    expect(onSubmit).not.toHaveBeenCalled();
    // the Enter that follows the composition sends
    expect(press(textarea, { keyCode: 13 })).toBe(true);
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it("does not send blank text, and adds no line to it either", () => {
    pointer(false);
    for (const blank of ["", "   ", "\n\n", " \t\n "]) {
      const { textarea, onSubmit } = setup({}, blank);
      expect(press(textarea)).toBe(true);
      expect(press(textarea, { ctrlKey: true })).toBe(true);
      expect(onSubmit).not.toHaveBeenCalled();
      expect(textarea.value).toBe(blank);
    }
  });

  it("does nothing while canSubmit says no: the text stays", () => {
    pointer(false);
    let can = false;
    const canSubmit = vi.fn(() => can);
    const { textarea, onSubmit } = setup({ canSubmit });
    expect(press(textarea)).toBe(true);
    expect(press(textarea, { ctrlKey: true })).toBe(true);
    expect(canSubmit).toHaveBeenCalled();
    expect(onSubmit).not.toHaveBeenCalled();
    expect(textarea.value).toBe("Rename the helper");
    can = true;
    press(textarea);
    expect(onSubmit.mock.calls).toEqual([["Rename the helper"]]);
  });

  it("under a finger Enter adds a line and only a chord sends", () => {
    pointer(true);
    const { textarea, onSubmit } = setup();
    expect(press(textarea)).toBe(false);
    expect(onSubmit).not.toHaveBeenCalled();
    expect(press(textarea, { ctrlKey: true })).toBe(true);
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it("submitOn 'enter' sends on Enter even under a finger", () => {
    pointer(true);
    const { textarea, onSubmit } = setup({ submitOn: "enter" });
    expect(press(textarea)).toBe(true);
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it("submitOn 'mod-enter' leaves Enter to the browser with a mouse too", () => {
    pointer(false);
    const { textarea, onSubmit } = setup({ submitOn: "mod-enter" });
    expect(press(textarea)).toBe(false);
    expect(onSubmit).not.toHaveBeenCalled();
    expect(press(textarea, { metaKey: true })).toBe(true);
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it("asks the page about the pointer at each key press, not once", () => {
    pointer(false);
    const { textarea, onSubmit } = setup();
    pointer(true);
    expect(press(textarea)).toBe(false);
    pointer(false);
    expect(press(textarea)).toBe(true);
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it("a held key sends once and adds no lines", () => {
    pointer(false);
    const { textarea, onSubmit } = setup();
    expect(press(textarea)).toBe(true);
    expect(press(textarea, { repeat: true })).toBe(true);
    expect(press(textarea, { repeat: true, ctrlKey: true })).toBe(true);
    expect(onSubmit).toHaveBeenCalledTimes(1);
    // where Enter adds a line, holding it adds lines
    pointer(true);
    expect(press(textarea, { repeat: true })).toBe(false);
  });

  it("leaves every other key alone", () => {
    pointer(false);
    const { textarea, onSubmit } = setup();
    for (const key of ["a", " ", "Tab", "Escape", "ArrowUp", "NumpadEnter"])
      expect(press(textarea, { key })).toBe(false);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("reads its handlers at each key press, so they can change after attaching", () => {
    pointer(false);
    const { textarea, onSubmit, handlers } = setup();
    handlers.submitOn = "mod-enter";
    expect(press(textarea)).toBe(false);
    const later = vi.fn();
    handlers.onSubmit = later;
    handlers.submitOn = "enter";
    press(textarea);
    expect(onSubmit).not.toHaveBeenCalled();
    expect(later.mock.calls).toEqual([["Rename the helper"]]);
  });

  it("cleanup removes every listener it added", () => {
    pointer(false);
    const textarea = document.createElement("textarea");
    textarea.value = "x";
    document.body.append(textarea);
    const add = vi.spyOn(textarea, "addEventListener");
    const remove = vi.spyOn(textarea, "removeEventListener");
    const onSubmit = vi.fn();
    const off = attachComposer(textarea, { onSubmit });
    expect(add.mock.calls.map(([type]) => type).sort()).toEqual(["input", "keydown"]);
    off();
    expect(remove.mock.calls.map(([type, listener]) => [type, listener])).toEqual(
      expect.arrayContaining(add.mock.calls.map(([type, listener]) => [type, listener])),
    );
    expect(remove).toHaveBeenCalledTimes(add.mock.calls.length);
    expect(press(textarea)).toBe(false);
    expect(onSubmit).not.toHaveBeenCalled();
  });
});

describe("fitComposer", () => {
  const laidOut = (scrollHeight: number, borders = 2) => {
    const textarea = document.createElement("textarea");
    document.body.append(textarea);
    Object.defineProperty(textarea, "scrollHeight", { configurable: true, get: () => scrollHeight });
    Object.defineProperty(textarea, "clientHeight", { configurable: true, get: () => 40 });
    Object.defineProperty(textarea, "offsetHeight", { configurable: true, get: () => 40 + borders });
    return textarea;
  };
  const supports = (yes: boolean) =>
    vi
      .spyOn(CSS, "supports")
      .mockImplementation(((property: string) => yes && property === "field-sizing") as typeof CSS.supports);

  it("makes the box as tall as its text, hairlines included, where the browser cannot", () => {
    supports(false);
    const textarea = laidOut(120);
    fitComposer(textarea);
    expect(textarea.style.height).toBe("122px");
  });

  it("lets the box shrink again when text is taken out", () => {
    supports(false);
    let text = 120;
    const textarea = document.createElement("textarea");
    document.body.append(textarea);
    // as a browser measures: never less than the height the box is held at
    Object.defineProperty(textarea, "scrollHeight", {
      configurable: true,
      get: () => Math.max(text, parseFloat(textarea.style.height) || 0),
    });
    fitComposer(textarea);
    expect(textarea.style.height).toBe("120px");
    text = 40;
    fitComposer(textarea);
    expect(textarea.style.height).toBe("40px");
  });

  it("does nothing where the browser sizes the box itself", () => {
    supports(true);
    const textarea = laidOut(120);
    textarea.style.height = "50px";
    fitComposer(textarea);
    expect(textarea.style.height).toBe("50px");
  });

  it("leaves the height to the style sheet while the box is not laid out", () => {
    supports(false);
    const textarea = laidOut(0);
    textarea.style.height = "50px";
    fitComposer(textarea);
    expect(textarea.style.height).toBe("");
  });

  it("is run by attachComposer at once and whenever the reader types", () => {
    supports(false);
    let height = 60;
    const textarea = document.createElement("textarea");
    document.body.append(textarea);
    Object.defineProperty(textarea, "scrollHeight", { configurable: true, get: () => height });
    const off = attachComposer(textarea, { onSubmit: () => undefined });
    expect(textarea.style.height).toBe("60px");
    height = 100;
    textarea.dispatchEvent(new Event("input", { bubbles: true }));
    expect(textarea.style.height).toBe("100px");
    off();
    height = 140;
    textarea.dispatchEvent(new Event("input", { bubbles: true }));
    expect(textarea.style.height).toBe("100px");
  });
});

describe("setComposerText", () => {
  it("writes the value and says so with an input event that bubbles", () => {
    const form = document.createElement("form");
    const textarea = document.createElement("textarea");
    textarea.value = "sent";
    form.append(textarea);
    document.body.append(form);
    const heard: string[] = [];
    form.addEventListener("input", (e) => heard.push((e.target as HTMLTextAreaElement).value));
    setComposerText(textarea, "");
    expect(textarea.value).toBe("");
    expect(heard).toEqual([""]);
    setComposerText(textarea, "back again");
    expect(heard).toEqual(["", "back again"]);
  });

  it("is heard by React's onChange on an uncontrolled text area", async () => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    const host = document.createElement("div");
    document.body.append(host);
    const heard: string[] = [];
    const root = createRoot(host);
    await act(async () =>
      root.render(
        createElement("textarea", {
          defaultValue: "sent",
          onChange: (e: { target: HTMLTextAreaElement }) => heard.push(e.target.value),
        }),
      ),
    );
    const textarea = host.querySelector("textarea")!;
    await act(async () => setComposerText(textarea, ""));
    expect(textarea.value).toBe("");
    expect(heard).toEqual([""]);
    await act(async () => root.unmount());
  });
});

describe("sendComposer and restoredDraft", () => {
  const draft = () => ({ clear: vi.fn(), restore: vi.fn<(text: string) => void>() });
  const settle = async () => {
    await Promise.resolve();
    await Promise.resolve();
  };

  it("hands the text over, then clears the box", () => {
    const d = draft();
    const order: string[] = [];
    d.clear.mockImplementation(() => void order.push("clear"));
    const onSubmit = vi.fn(() => void order.push("submit"));
    expect(sendComposer("hello", onSubmit, d)).toBe(true);
    expect(onSubmit.mock.calls).toEqual([["hello"]]);
    expect(order).toEqual(["submit", "clear"]);
    expect(d.restore).not.toHaveBeenCalled();
  });

  it("does not send blank text", () => {
    const d = draft();
    const onSubmit = vi.fn();
    for (const blank of ["", "  ", "\n\t "]) expect(sendComposer(blank, onSubmit, d)).toBe(false);
    expect(sendComposer(undefined as unknown as string, onSubmit, d)).toBe(false);
    expect(onSubmit).not.toHaveBeenCalled();
    expect(d.clear).not.toHaveBeenCalled();
  });

  it("keeps the text when onSubmit returns false", () => {
    const d = draft();
    expect(sendComposer("hello", () => false, d)).toBe(false);
    expect(d.clear).not.toHaveBeenCalled();
    expect(d.restore).not.toHaveBeenCalled();
  });

  it("clears for any other result: nothing, true, null, a number", () => {
    for (const result of [undefined, true, null, 0, "ok"]) {
      const d = draft();
      expect(sendComposer("hello", () => result, d)).toBe(true);
      expect(d.clear).toHaveBeenCalledTimes(1);
    }
  });

  it("clears at once for a promise and leaves the box empty when it resolves", async () => {
    const d = draft();
    let done!: (value?: unknown) => void;
    sendComposer("hello", () => new Promise((resolve) => (done = resolve)), d);
    expect(d.clear).toHaveBeenCalledTimes(1);
    done();
    await settle();
    expect(d.restore).not.toHaveBeenCalled();
  });

  it("puts the text back when the promise rejects, or resolves to false", async () => {
    const rejected = draft();
    sendComposer("first try", () => Promise.reject(new Error("offline")), rejected);
    await settle();
    expect(rejected.clear).toHaveBeenCalledTimes(1);
    expect(rejected.restore.mock.calls).toEqual([["first try"]]);
    const refused = draft();
    sendComposer("second try", () => Promise.resolve(false), refused);
    await settle();
    expect(refused.restore.mock.calls).toEqual([["second try"]]);
  });

  it("leaves the text, and the error to its owner, when onSubmit throws", () => {
    const d = draft();
    expect(() =>
      sendComposer(
        "hello",
        () => {
          throw new Error("boom");
        },
        d,
      ),
    ).toThrow("boom");
    expect(d.clear).not.toHaveBeenCalled();
    expect(d.restore).not.toHaveBeenCalled();
  });

  it("restoredDraft gives the text back, above whatever was typed since", () => {
    expect(restoredDraft("not sent", "")).toBe("not sent");
    expect(restoredDraft("not sent", "  \n")).toBe("not sent");
    expect(restoredDraft("not sent", "typed since")).toBe("not sent\ntyped since");
  });

  it("works end to end on an uncontrolled text area: cleared on send, restored on failure under a new draft", async () => {
    const textarea = document.createElement("textarea");
    textarea.value = "deploy it";
    document.body.append(textarea);
    let fail!: (reason: Error) => void;
    sendComposer(textarea.value, () => new Promise((_, reject) => (fail = reject)), {
      clear: () => setComposerText(textarea, ""),
      restore: (text) => setComposerText(textarea, restoredDraft(text, textarea.value)),
    });
    expect(textarea.value).toBe("");
    textarea.value = "and then";
    fail(new Error("connection lost"));
    await settle();
    expect(textarea.value).toBe("deploy it\nand then");
  });
});

describe("the composer's button", () => {
  it.each([
    ["a click long after the send", { detail: 1 }, { now: 5000, sent: 1000 }, false],
    ["a click when nothing was ever sent", { detail: 1 }, { now: 5000, sent: null }, false],
    ["a keyboard press", { detail: 0 }, { now: 5000, sent: null }, false],
    ["the second click of a double click", { detail: 2 }, { now: 5000, sent: null }, true],
    ["a held key", { repeat: true }, { now: 5000, sent: null }, true],
    ["399 ms after the send", {}, { now: 1399, sent: 1000 }, true],
    ["400 ms after the send", {}, { now: 1400, sent: 1000 }, false],
    ["a clock that went backwards", {}, { now: 900, sent: 1000 }, false],
  ])("shouldIgnoreStop: %s", (_name, event, state, ignored) => {
    expect(STOP_GUARD_MS).toBe(400);
    expect(shouldIgnoreStop(event, state)).toBe(ignored);
  });

  it.each([
    ["a click when this button never stopped anything", { detail: 1 }, { now: 5000, stopped: null }, false],
    ["a second click when it never stopped anything", { detail: 2 }, { now: 5000, stopped: null }, false],
    ["a click long after the stop", { detail: 1 }, { now: 5000, stopped: 1000 }, false],
    ["a keyboard press long after the stop", { detail: 0 }, { now: 5000, stopped: 1000 }, false],
    ["the second click of the double click that stopped", { detail: 2 }, { now: 5000, stopped: 1000 }, true],
    ["a held key after the stop", { repeat: true }, { now: 5000, stopped: 1000 }, true],
    ["399 ms after the stop", {}, { now: 1399, stopped: 1000 }, true],
    ["400 ms after the stop", {}, { now: 1400, stopped: 1000 }, false],
    ["a clock that went backwards", {}, { now: 900, stopped: 1000 }, false],
  ])("shouldIgnoreSend: %s", (_name, event, state, ignored) => {
    expect(shouldIgnoreSend(event, state)).toBe(ignored);
  });

  const setup = () => {
    vi.useFakeTimers();
    const button = document.createElement("button");
    button.type = "button";
    document.body.append(button);
    let action: "send" | "stop" = "send";
    const onSend = vi.fn(() => void (action = "stop"));
    const onStop = vi.fn(() => void (action = "send"));
    const off = attachComposerButton(button, { action: () => action, onSend, onStop });
    disposers.push(off);
    const click = (detail = 1) =>
      button.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, detail }));
    return { button, onSend, onStop, off, click, set: (next: "send" | "stop") => (action = next) };
  };

  it("sends while it is Send and stops while it is Stop", () => {
    const { onSend, onStop, click } = setup();
    click();
    expect(onSend).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(STOP_GUARD_MS);
    click();
    expect(onStop).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(STOP_GUARD_MS);
    click();
    expect(onSend).toHaveBeenCalledTimes(2);
  });

  it("a double click on Send sends once and does not stop the turn it started", () => {
    const { onSend, onStop, click } = setup();
    click(1);
    click(2);
    expect(onSend).toHaveBeenCalledTimes(1);
    expect(onStop).not.toHaveBeenCalled();
  });

  it("does not stop within 400 ms of its own send, and does after", () => {
    const { onStop, click } = setup();
    click();
    vi.advanceTimersByTime(STOP_GUARD_MS - 1);
    click();
    expect(onStop).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    click();
    expect(onStop).toHaveBeenCalledTimes(1);
  });

  it("a double click on Stop stops once and does not send the draft in the box", () => {
    const { onSend, onStop, click, set } = setup();
    set("stop");
    click(1);
    // the turn has ended and the button reads Send again, under the same pointer
    click(2);
    click(3);
    expect(onStop).toHaveBeenCalledTimes(1);
    expect(onSend).not.toHaveBeenCalled();
  });

  it("does not send within 400 ms of its own stop, and does after", () => {
    const { onSend, onStop, click, set } = setup();
    set("stop");
    click();
    vi.advanceTimersByTime(STOP_GUARD_MS - 1);
    click();
    expect(onSend).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    click();
    expect(onSend).toHaveBeenCalledTimes(1);
    expect(onStop).toHaveBeenCalledTimes(1);
  });

  it("once it has sent again, a stop from long ago no longer holds back a second click", () => {
    const { onSend, onStop, click, set } = setup();
    set("stop");
    click();
    vi.advanceTimersByTime(60_000);
    // refused by the app: the button still reads Send, and the reader presses again at once
    onSend.mockImplementation(() => undefined);
    click(1);
    click(2);
    expect(onSend).toHaveBeenCalledTimes(2);
    expect(onStop).toHaveBeenCalledTimes(1);
  });

  it("sends at once when the turn was stopped some other way", () => {
    const { onSend, click } = setup();
    click();
    expect(onSend).toHaveBeenCalledTimes(1);
  });

  it("stops at once when the turn was not started by this button", () => {
    const { onStop, click, set } = setup();
    set("stop");
    click();
    expect(onStop).toHaveBeenCalledTimes(1);
  });

  it("cancels a held Enter, and does nothing while marked disabled", () => {
    const { button, onSend, click } = setup();
    const held = new KeyboardEvent("keydown", { key: "Enter", repeat: true, bubbles: true, cancelable: true });
    button.dispatchEvent(held);
    expect(held.defaultPrevented).toBe(true);
    const first = new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true });
    button.dispatchEvent(first);
    expect(first.defaultPrevented).toBe(false);
    button.setAttribute("aria-disabled", "true");
    click();
    expect(onSend).not.toHaveBeenCalled();
    button.removeAttribute("aria-disabled");
    click();
    expect(onSend).toHaveBeenCalledTimes(1);
  });

  it("cleanup removes its listeners", () => {
    const { button, onSend, off, click } = setup();
    off();
    click();
    const held = new KeyboardEvent("keydown", { key: "Enter", repeat: true, bubbles: true, cancelable: true });
    button.dispatchEvent(held);
    expect(onSend).not.toHaveBeenCalled();
    expect(held.defaultPrevented).toBe(false);
  });
});
