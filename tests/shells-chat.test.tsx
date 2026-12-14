// @vitest-environment jsdom
// The chat components mounted in both shells, with identical expectations: the bindings that read a store, the
// thread, a question on its own, the plan, the composer, and a whole chat driven by an ACP session.
import { act, StrictMode, useEffect, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { flushSync, mount, unmount } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";
import { connectAcpChat, createAcpChat, type AcpChat, type AcpPort } from "../src/core/chat/acp-chat";
import type { ChatSource } from "../src/core/chat/chat";
import {
  appendChunk,
  createChatState,
  endTurn,
  openQuestion,
  settleQuestion,
  startTurn,
  upsertTool,
  type ChatAnswer,
  type ChatItem,
  type ChatQuestion as Question,
  type ChatState,
} from "../src/core/chat/chat-model";
import { createChat } from "../src/core/chat/chat-store";
import { questionCard, questionControl } from "../src/core/chat/chat-thread";
import type { SchemaField } from "../src/core/ui/schema-fields";
import { Chat, type ChatProps } from "../src/react/chat";
import { ChatComposer, type ChatComposerProps } from "../src/react/chat-composer";
import { ChatPlan } from "../src/react/chat-plan";
import { ChatQuestion, type ChatQuestionProps } from "../src/react/chat-question";
import { ChatThread, type ChatThreadProps } from "../src/react/chat-thread";
import { useChat } from "../src/react/use-chat";
import SvelteChat from "../src/svelte/Chat.svelte";
import SvelteChatComposer from "../src/svelte/ChatComposer.svelte";
import SvelteChatPlan from "../src/svelte/ChatPlan.svelte";
import SvelteChatQuestion from "../src/svelte/ChatQuestion.svelte";
import SvelteChatThread from "../src/svelte/ChatThread.svelte";
import ChatComposerBound from "./fixtures/ChatComposerBound.svelte";
import ChatHost from "./fixtures/ChatHost.svelte";
import ChatStoreHost from "./fixtures/ChatStoreHost.svelte";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const SHELLS = ["react", "svelte"] as const;
type Shell = (typeof SHELLS)[number];

/* ── the page: clocks, what the frameworks say, and everything a component could leave behind ── */

interface Heard {
  target: EventTarget;
  type: string;
  listener: unknown;
  capture: boolean;
}
/** Listeners added and not yet removed, observers still observing: a component that is gone must have none. */
const page = {
  listeners: [] as Heard[],
  observers: new Set<object>(),
  watching: false,
};
const captureOf = (options: unknown) =>
  typeof options === "boolean" ? options : typeof options === "object" && options !== null && "capture" in options;

const cleanups: (() => void)[] = [];
let errors: MockInstance<typeof console.error>;
let warnings: MockInstance<typeof console.warn>;

beforeEach(() => {
  vi.useFakeTimers();
  errors = vi.spyOn(console, "error").mockImplementation(() => {});
  warnings = vi.spyOn(console, "warn").mockImplementation(() => {});
  page.listeners = [];
  page.observers = new Set();
  page.watching = false;

  const add = EventTarget.prototype.addEventListener;
  const remove = EventTarget.prototype.removeEventListener;
  vi.spyOn(EventTarget.prototype, "addEventListener").mockImplementation(function (
    this: EventTarget,
    type: string,
    listener: EventListenerOrEventListenerObject | null,
    options?: boolean | AddEventListenerOptions,
  ) {
    const capture = captureOf(options) === true;
    const known = page.listeners.some(
      (l) => l.target === this && l.type === type && l.listener === listener && l.capture === capture,
    );
    if (page.watching && listener && !known) page.listeners.push({ target: this, type, listener, capture });
    return add.call(this, type, listener, options);
  });
  vi.spyOn(EventTarget.prototype, "removeEventListener").mockImplementation(function (
    this: EventTarget,
    type: string,
    listener: EventListenerOrEventListenerObject | null,
    options?: boolean | EventListenerOptions,
  ) {
    const capture = captureOf(options) === true;
    page.listeners = page.listeners.filter(
      (l) => !(l.target === this && l.type === type && l.listener === listener && l.capture === capture),
    );
    return remove.call(this, type, listener, options);
  });

  const Mutations = globalThis.MutationObserver;
  vi.stubGlobal(
    "MutationObserver",
    class extends Mutations {
      observe(target: Node, options?: MutationObserverInit) {
        page.observers.add(this);
        super.observe(target, options);
      }
      disconnect() {
        page.observers.delete(this);
        super.disconnect();
      }
    },
  );
  // jsdom has no ResizeObserver: one that only says whether it is still observing
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {
        page.observers.add(this);
      }
      unobserve() {}
      disconnect() {
        page.observers.delete(this);
      }
    },
  );
});
afterEach(() => {
  cleanups.splice(0).forEach((fn) => fn());
  document.body.innerHTML = "";
  // neither framework has anything to say about a chat: checked for every test here
  const said = [...errors.mock.calls, ...warnings.mock.calls].map((call) => String(call[0]).slice(0, 300));
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
  expect(said).toEqual([]);
});

/** One animation frame (or several) for both frameworks. */
const frame = (times = 1) => {
  for (let i = 0; i < times; i++) {
    act(() => void vi.advanceTimersByTime(16));
    // what a frame changed is drawn before the next one comes, as in a page
    flushSync();
  }
};
/** Lets promises and observers that are due run. */
const settle = async () => {
  for (let i = 0; i < 3; i++) await act(async () => void (await Promise.resolve()));
  flushSync();
};
/** Past the guard that drops a press too soon after a card appeared or an answer was given. */
const wait = (ms = 400) => {
  act(() => void vi.advanceTimersByTime(ms));
  flushSync();
};

const host = () => document.body.appendChild(document.createElement("div"));

interface Mounted<P> {
  el: HTMLElement;
  /** Renders again with some props replaced, as a parent would. */
  set(next: Partial<P>): void;
  unmount(): void;
}

function react<P extends object>(
  view: (props: P) => ReactNode,
  initial: P,
  { strict = false }: { strict?: boolean } = {},
): Mounted<P> {
  const el = host();
  let props = initial;
  let root!: Root;
  const tree = () => (strict ? <StrictMode>{view(props)}</StrictMode> : view(props));
  act(() => void (root = createRoot(el)));
  // React listens on its root for good: what is counted is what the components add
  page.watching = true;
  act(() => root.render(tree()));
  let gone = false;
  const off = () => {
    if (gone) return;
    gone = true;
    act(() => root.unmount());
  };
  cleanups.push(off);
  return {
    el,
    set(next) {
      props = { ...props, ...next };
      act(() => root.render(tree()));
    },
    unmount: off,
  };
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function svelte<P extends object>(component: any, initial: P): Mounted<P> {
  const el = host();
  page.watching = true;
  const instance = mount(ChatHost, { target: el, props: { component, initial } }) as { set(next: Partial<P>): void };
  flushSync();
  let gone = false;
  const off = () => {
    if (gone) return;
    gone = true;
    void unmount(instance);
    flushSync();
  };
  cleanups.push(off);
  return {
    el,
    set(next) {
      instance.set(next);
      flushSync();
    },
    unmount: off,
  };
}

/** Props as both shells take them: the React spelling, with `class` handed to Svelte under its own name. */
const forSvelte = <P extends { className?: string }>({ className, ...rest }: P) => ({ ...rest, class: className });

const mountChat = (shell: Shell, props: ChatProps, options?: { strict?: boolean }): Mounted<ChatProps> =>
  shell === "react"
    ? react(
        (p: ChatProps) => (
          <div className="h-96">
            <Chat {...p} />
          </div>
        ),
        props,
        options,
      )
    : svelte(SvelteChat, forSvelte(props));
const mountThread = (shell: Shell, props: ChatThreadProps, options?: { strict?: boolean }): Mounted<ChatThreadProps> =>
  shell === "react"
    ? react((p: ChatThreadProps) => <ChatThread {...p} />, props, options)
    : svelte(SvelteChatThread, forSvelte(props));
const mountQuestion = (shell: Shell, props: ChatQuestionProps): Mounted<ChatQuestionProps> =>
  shell === "react"
    ? react((p: ChatQuestionProps) => <ChatQuestion {...p} />, props)
    : svelte(SvelteChatQuestion, forSvelte(props));
const mountComposer = (shell: Shell, props: ChatComposerProps): Mounted<ChatComposerProps> =>
  shell === "react"
    ? react((p: ChatComposerProps) => <ChatComposer {...p} />, props)
    : svelte(SvelteChatComposer, forSvelte(props));

/* ── a page as a reader meets it ── */

const $ = <T extends HTMLElement = HTMLElement>(root: ParentNode, selector: string): T => {
  const found = root.querySelector<T>(selector);
  if (!found) throw new Error(`nothing matches ${selector}`);
  return found;
};
const button = (root: ParentNode, name: string): HTMLButtonElement => {
  const found = [...root.querySelectorAll("button")].filter(
    (b) => (b.getAttribute("aria-label") ?? b.textContent ?? "").trim() === name,
  );
  if (found.length !== 1) throw new Error(`${found.length} buttons named "${name}"`);
  return found[0];
};
const card = (root: ParentNode, id: string) => {
  const found = questionCard(root, id);
  if (!found) throw new Error(`no question ${id}`);
  return found;
};
const textOf = (el: Element) => (el.textContent ?? "").replace(/\s+/g, " ").trim();

/** Types into a control the way a reader does: the value, then the event both frameworks listen for. */
function type(control: HTMLInputElement | HTMLTextAreaElement, text: string) {
  const proto = control instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  const before = control.value;
  act(() => {
    Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(control, before + text);
    control.setSelectionRange(control.value.length, control.value.length);
    control.dispatchEvent(new InputEvent("input", { bubbles: true, data: text, inputType: "insertText" }));
  });
  flushSync();
}
/** A key pressed on whatever has focus. Returns whether the page let the key do its own work. */
function press(key: string, more: KeyboardEventInit = {}): boolean {
  const target = document.activeElement ?? document.body;
  let free = true;
  act(() => {
    free = target.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...more }));
    target.dispatchEvent(new KeyboardEvent("keyup", { key, bubbles: true, cancelable: true, ...more }));
  });
  flushSync();
  return free;
}
/**
 * Enter or Space on the button that has focus. jsdom does not turn the key into a click as a browser does, so the
 * click is sent here, as the keyboard sends it: with no pointer and no count.
 */
function activate(key: "Enter" | " " = "Enter") {
  const target = document.activeElement as HTMLElement;
  if (press(key)) {
    act(() => void target.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, detail: 0 })));
    flushSync();
  }
}
/** A press of the mouse on a button: it takes focus, then clicks once. */
function click(target: HTMLElement) {
  act(() => {
    target.focus();
    target.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, detail: 1 }));
  });
  flushSync();
}
/** Moves focus the way Tab does in a page: to the next thing that can take it, in document order. */
function tab(back = false) {
  const stops = [
    ...document.querySelectorAll<HTMLElement>(
      "a[href], button, input, select, textarea, summary, [tabindex]:not([tabindex='-1'])",
    ),
  ].filter((el) => !el.hasAttribute("disabled") && el.tabIndex >= 0 && !el.closest("details:not([open]) > :not(summary)"));
  const at = stops.indexOf(document.activeElement as HTMLElement);
  const next = stops[at + (back ? -1 : 1)];
  if (!next) throw new Error("no further tab stop");
  act(() => next.focus());
  flushSync();
  return next;
}

/* ── the same page in two shells ── */

const ID_REFS = [
  "for",
  "aria-labelledby",
  "aria-describedby",
  "aria-controls",
  "aria-owns",
  "aria-errormessage",
  "aria-activedescendant",
  "popovertarget",
  "list",
  "form",
];
/**
 * A page as lines of text, one element or text each, for comparing two shells element for element. Attributes are
 * sorted, ids that a framework made up are numbered in the order they appear, comments (the frameworks' own
 * markers) are left out, and what a control holds is written beside it.
 */
function serialise(root: Element): string[] {
  const ids = new Map<string, string>();
  for (const el of root.querySelectorAll("[id]")) if (!ids.has(el.id)) ids.set(el.id, `ID${ids.size + 1}`);
  const names = new Map<string, string>();
  const lines: string[] = [];
  const walk = (node: Node, depth: number) => {
    const pad = "  ".repeat(depth);
    let words = "";
    const flush = () => {
      const said = words.replace(/\s+/g, " ").trim();
      if (said !== "") lines.push(`${pad}"${said}"`);
      words = "";
    };
    for (const child of node.childNodes) {
      if (child.nodeType === Node.TEXT_NODE) words += child.nodeValue;
      if (!(child instanceof Element)) continue;
      flush();
      const attrs = [...child.attributes]
        .map(({ name, value }) => {
          let shown = value;
          if (name === "id") shown = ids.get(value) ?? value;
          else if (ID_REFS.includes(name))
            shown = value
              .split(/\s+/)
              .map((ref) => ids.get(ref) ?? ref)
              .join(" ");
          else if (name === "name") {
            // a group of radios is named after the id a framework made up: numbered like the ids
            if (!names.has(value)) names.set(value, `NAME${names.size + 1}`);
            shown = names.get(value)!;
          } else if (name === "class") shown = value.split(/\s+/).filter(Boolean).join(" ");
          else if (name === "style") shown = (child as HTMLElement).style.cssText;
          return shown === "" ? name : `${name}="${shown}"`;
        })
        // the namespace of drawn elements is theirs either way: only one shell writes it out as an attribute too
        .filter((attr) => !attr.startsWith("xmlns="))
        .sort();
      const held: string[] = [];
      if (child instanceof HTMLTextAreaElement || child instanceof HTMLSelectElement)
        held.push(`{value=${child.value}}`);
      if (child instanceof HTMLInputElement)
        held.push(child.type === "checkbox" || child.type === "radio" ? `{checked=${child.checked}}` : `{value=${child.value}}`);
      if (child instanceof HTMLDetailsElement) held.push(`{open=${child.open}}`);
      if (child === document.activeElement) held.push("{focus}");
      lines.push(`${pad}<${[child.localName, ...attrs, ...held].join(" ")}>`);
      // a text area's text is its value
      if (!(child instanceof HTMLTextAreaElement)) walk(child, depth + 1);
    }
    flush();
  };
  walk(root, 0);
  return lines;
}

/* ── an agent, scripted: the JSON an ACP agent sends, and what it is sent ── */

const SESSION = "sess_1";
const update = (body: Record<string, unknown>) => ({ sessionId: SESSION, update: body });
const says = (text: string, messageId = "msg_1") =>
  update({ sessionUpdate: "agent_message_chunk", content: { type: "text", text }, messageId });
const thinks = (text: string, messageId = "th_1") =>
  update({ sessionUpdate: "agent_thought_chunk", content: { type: "text", text }, messageId });
const PERMISSION = {
  sessionId: SESSION,
  toolCall: {
    toolCallId: "call_1",
    title: "Run `git push --force`",
    kind: "execute",
    status: "pending",
    rawInput: { command: "git push --force" },
  },
  options: [
    { optionId: "allow", name: "Allow", kind: "allow_once" },
    { optionId: "always", name: "Always allow", kind: "allow_always" },
    { optionId: "reject", name: "Reject", kind: "reject_once" },
  ],
};
const FORM = {
  mode: "form",
  sessionId: SESSION,
  message: "Which branch should this go to?",
  requestedSchema: {
    type: "object",
    properties: {
      branch: { type: "string", title: "Branch name", description: "A new branch is made if there is none." },
      draft: { type: "boolean", title: "Open as a draft", default: false },
    },
    required: ["branch"],
  },
};
const CONFIRM = { mode: "form", sessionId: SESSION, message: "Delete the branch?", requestedSchema: {} };
const PAGE = {
  mode: "url",
  sessionId: SESSION,
  elicitationId: "elic_42",
  url: "https://example.com/authorize?state=abc",
  message: "Sign in to the registry",
};
const OPTIONS = [
  {
    id: "mode",
    name: "Mode",
    category: "mode",
    type: "select",
    currentValue: "ask",
    options: [
      { value: "ask", name: "Ask first" },
      { value: "code", name: "Write code" },
    ],
  },
  {
    id: "model",
    name: "Model",
    category: "model",
    type: "select",
    currentValue: "large",
    options: [
      { value: "large", name: "Large" },
      { value: "small", name: "Small" },
    ],
  },
];

interface Wired extends ChatSource<ChatState> {
  onSubmit: (text: string) => unknown;
  onStop: () => void;
  onAnswer: (questionId: string, answer: ChatAnswer) => void;
  onOptionChange: (optionId: string, value: string) => void;
  onOpen: (href: string) => void;
}
/** A chat on a connection whose other end is the test: what was sent is kept, and the prompt is answered by hand. */
function connect() {
  const chat = createAcpChat();
  const requests: { method: string; params: unknown }[] = [];
  const notes: { method: string; params: unknown }[] = [];
  let answerPrompt: ((result: unknown) => void) | undefined;
  const port: AcpPort = {
    request(method, params) {
      requests.push({ method, params });
      if (method === "session/prompt") return new Promise((resolve) => void (answerPrompt = resolve));
      return Promise.resolve({});
    },
    notify(method, params) {
      notes.push({ method, params });
      return Promise.resolve();
    },
  };
  const link = connectAcpChat(chat, port);
  const opened: string[] = [];
  /** How many listeners the page has on the store right now. */
  let listening = 0;
  chat.start(
    { sessionId: SESSION, configOptions: OPTIONS } as Parameters<AcpChat["start"]>[0],
    { agentInfo: { name: "claude-code", title: "Claude" } } as Parameters<AcpChat["start"]>[1],
  );
  const wired: Wired = {
    get: chat.get,
    subscribe(listener) {
      listening++;
      const off = chat.subscribe(listener);
      let on = true;
      return () => {
        if (on) listening--;
        on = false;
        off();
      };
    },
    onSubmit: (text) => link.send(text),
    onStop: () => link.stop(),
    onAnswer: (id, answer) => void chat.answer(id, answer),
    onOptionChange: (id, value) => void link.setOption(id, value),
    onOpen: (href) => void opened.push(href),
  };
  return {
    chat,
    wired,
    requests,
    notes,
    opened,
    listening: () => listening,
    /** The agent ends the turn: the answer to `session/prompt`. */
    end: (stopReason = "end_turn") => answerPrompt?.({ stopReason }),
    update: (body: unknown) => chat.sessionUpdate(body as Parameters<AcpChat["sessionUpdate"]>[0]),
    permission: (body: unknown = PERMISSION) =>
      chat.requestPermission(body as Parameters<AcpChat["requestPermission"]>[0]),
    elicit: (body: unknown) => chat.elicit(body as Parameters<AcpChat["elicit"]>[0]),
  };
}
type Connection = ReturnType<typeof connect>;

/** The React page that reads a store with `useChat`, the way the Svelte fixture reads it with `chatState`. */
function StoreHost({ wired, label, onRead, onRender }: StoreHostProps) {
  const state = useChat(wired);
  onRender?.();
  useEffect(() => void onRead?.(), [state, onRead]);
  return (
    <div className="h-96">
      <Chat
        state={state}
        label={label}
        onSubmit={(text) => wired.onSubmit(text)}
        onStop={() => wired.onStop()}
        onAnswer={(id, answer) => wired.onAnswer(id, answer)}
        onOptionChange={wired.onOptionChange}
        onOpen={wired.onOpen}
      />
    </div>
  );
}
interface StoreHostProps {
  wired: Wired;
  label: string;
  /** Called each time what was read from the store changed. */
  onRead?: () => void;
  /** Called each time the host renders (React only). */
  onRender?: () => void;
}
interface StoreMounted {
  el: HTMLElement;
  /** Puts another store in this one's place on the same component. */
  swap(next: Wired): void;
  unmount(): void;
}
function mountStore(shell: Shell, props: StoreHostProps, options?: { strict?: boolean }): StoreMounted {
  if (shell === "react") {
    const at = react((p: StoreHostProps) => <StoreHost {...p} />, props, options);
    return { el: at.el, swap: (wired) => at.set({ wired }), unmount: at.unmount };
  }
  const el = host();
  page.watching = true;
  const instance = mount(ChatStoreHost, {
    target: el,
    props: { initial: props.wired, label: props.label, onRead: props.onRead ?? (() => {}) },
  }) as { swap(next: Wired): void };
  flushSync();
  let gone = false;
  const off = () => {
    if (gone) return;
    gone = true;
    void unmount(instance);
    flushSync();
  };
  cleanups.push(off);
  return {
    el,
    swap(next) {
      instance.swap(next);
      flushSync();
    },
    unmount: off,
  };
}

const openIds = (state: ChatState) =>
  state.items.filter((item): item is Question => item.kind === "question" && item.status === "blocked").map((q) => q.id);

/* ── states made by hand, for components that are handed one ── */

const ALLOW = [
  { id: "yes", label: "Allow", intent: "allow" as const },
  { id: "no", label: "Reject", intent: "reject" as const },
];
const NAME: SchemaField = { type: "text", key: "name", label: "Branch name", required: true };
const DRAFT: SchemaField = { type: "boolean", key: "draft", label: "Open as a draft", required: false };
const running = (text = "Go") => startTurn(createChatState(), 1, [{ type: "text", text }]);
const say = (state: ChatState, words: string, messageId = "m") =>
  appendChunk(state, "agent", { type: "text", text: words }, { messageId });
const askAllow = (state: ChatState, title: string) =>
  openQuestion(state, { title, ask: { type: "options", options: ALLOW } });
const askForm = (state: ChatState, title: string, fields: SchemaField[] = [NAME, DRAFT]) =>
  openQuestion(state, { title, ask: { type: "form", fields } });
const lastId = (state: ChatState) => state.items[state.items.length - 1].id;
const finish = (state: ChatState) => endTurn(state, 1, { kind: "stop", reason: "end_turn" });
const nothing = () => {};
/** The buttons drawn as the one primary action. */
const primaries = (root: ParentNode) =>
  [...root.querySelectorAll("button")].filter((b) => b.className.split(/\s+/).includes("bg-signal"));

/* ── the bindings ── */

describe.each(SHELLS)("reading a store: %s", (shell) => {
  it("shows the store's state at most once per frame, and always its last", () => {
    const at = connect();
    let reads = 0;
    const shown = mountStore(shell, { wired: at.wired, label: "Chat", onRead: () => reads++ });
    expect(reads).toBe(1);
    expect(at.listening()).toBe(1);
    void at.wired.onSubmit("Go");
    for (let i = 0; i < 50; i++) at.update(says(`w${i} `));
    // fifty-one changes, none drawn yet
    expect(shown.el.querySelector("[data-item=message]")).toBeNull();
    expect(reads).toBe(1);
    frame();
    expect(reads).toBe(2);
    const reply = $(shown.el, "[data-role=agent]");
    expect(textOf(reply)).toBe(Array.from({ length: 50 }, (_, i) => `w${i}`).join(" "));
    for (let i = 50; i < 60; i++) at.update(says(`w${i} `));
    frame();
    expect(reads).toBe(3);
    expect(textOf(reply)).toContain("w59");
    // a quiet store asks for no frames
    expect(vi.getTimerCount()).toBe(0);
    frame(3);
    expect(reads).toBe(3);
  });

  it("uses a timer while the page is hidden, where no frame comes", () => {
    const at = connect();
    let reads = 0;
    const shown = mountStore(shell, { wired: at.wired, label: "Chat", onRead: () => reads++ });
    vi.spyOn(document, "hidden", "get").mockReturnValue(true);
    void at.wired.onSubmit("Go");
    at.update(says("Hidden words."));
    wait(99);
    expect(reads).toBe(1);
    wait(1);
    expect(reads).toBe(2);
    expect(textOf($(shown.el, "[data-role=agent]"))).toBe("Hidden words.");
  });

  it("lives with a store that calls its listener while it is being subscribed to", () => {
    const next = say(running(), "Said at once.");
    let state = createChatState();
    let told = 0;
    const eager: Wired = {
      get: () => state,
      subscribe(listener) {
        state = next;
        told++;
        listener(state);
        return nothing;
      },
      onSubmit: nothing,
      onStop: nothing,
      onAnswer: nothing,
      onOptionChange: nothing,
      onOpen: nothing,
    };
    const shown = mountStore(shell, { wired: eager, label: "Chat" });
    frame();
    expect(told).toBeGreaterThan(0);
    expect(textOf($(shown.el, "[data-role=agent]"))).toBe("Said at once.");
  });

  it("follows another store put in its place, and lets go of the first", async () => {
    const first = connect();
    const second = connect();
    void first.wired.onSubmit("First prompt");
    first.update(says("From the first."));
    void second.wired.onSubmit("Second prompt");
    second.update(says("From the second."));
    const shown = mountStore(shell, { wired: first.wired, label: "Chat" });
    expect(textOf($(shown.el, "[data-role=agent]"))).toBe("From the first.");
    const list = $(shown.el, "ol[data-chat]");
    shown.swap(second.wired);
    await settle();
    // at once, without waiting for a frame: and it is another transcript, drawn afresh
    expect(textOf($(shown.el, "[data-role=agent]"))).toBe("From the second.");
    expect($(shown.el, "ol[data-chat]")).not.toBe(list);
    expect(first.listening()).toBe(0);
    expect(second.listening()).toBe(1);
    // the first store is not heard any more, the second is
    first.update(says(" More from the first."));
    second.update(says(" And more."));
    expect(vi.getTimerCount()).toBe(1);
    frame();
    expect(textOf($(shown.el, "[data-role=agent]"))).toBe("From the second. And more.");
    // what the reader does goes to the store that is shown
    const box = $<HTMLTextAreaElement>(shown.el, "textarea");
    second.end();
    await settle();
    frame();
    type(box, "Next");
    box.focus();
    press("Enter");
    expect(second.requests.filter((r) => r.method === "session/prompt")).toHaveLength(2);
    expect(first.requests.filter((r) => r.method === "session/prompt")).toHaveLength(1);
  });

  it("stops listening when it is unmounted, with a change still waiting to be drawn", async () => {
    const at = connect();
    const shown = mountStore(shell, { wired: at.wired, label: "Chat" });
    void at.wired.onSubmit("Go");
    expect(vi.getTimerCount()).toBeGreaterThan(0);
    shown.unmount();
    await settle();
    expect(at.listening()).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
    // and the store goes on without it
    expect(() => at.update(says("Nobody reads this."))).not.toThrow();
    expect(vi.getTimerCount()).toBe(0);
  });
});

/* ── a whole session, the same in both shells ── */

/** What a session's page looked like at each point worth looking at. */
type Snapshots = Record<string, string[]>;

/**
 * One session from an empty chat to a finished turn, with every kind of question answered on the way. The
 * expectations are the same for both shells; what the page looked like at each point is returned, so the two can be
 * compared element for element.
 */
async function play(shell: Shell): Promise<Snapshots> {
  const seen: Snapshots = {};
  const at = connect();
  const shown = mountStore(shell, { wired: at.wired, label: "Chat with the build agent" });
  const look = (name: string) => void (seen[name] = serialise(shown.el));
  const rows = () => [...shown.el.querySelectorAll<HTMLElement>("ol[data-chat] > li")].map((li) => li.dataset.item);
  const status = () => textOf($(shown.el, "[data-chat-header] [data-part=status]"));
  const box = $<HTMLTextAreaElement>(shown.el, "textarea");
  const action = $<HTMLButtonElement>(shown.el, "[data-part=action]");
  const said = (level: "polite" | "assertive") =>
    [...shown.el.querySelectorAll(`[data-chat-announcer=${level}] > *`)].map(textOf);

  /* empty */
  const region = $(shown.el, "[role=region]");
  expect(region.getAttribute("aria-label")).toBe("Chat with the build agent");
  expect(region.tabIndex).toBe(0);
  // until the session has a title, the chat's own name is its heading
  expect(textOf($(shown.el, "h3[data-part=title]"))).toBe("Chat with the build agent");
  expect(box.getAttribute("aria-label")).toBe("Message Claude");
  expect(box.placeholder).toBe("Message Claude");
  expect(textOf(action)).toBe("Send");
  expect(primaries(shown.el)).toEqual([action]);
  expect(textOf($(shown.el, "[data-part=hint]"))).toBe("Enter sends. Shift+Enter adds a line.");
  expect(box.getAttribute("aria-describedby")).toBe($(shown.el, "[data-part=hint]").id);
  // one menu per option the session offers, named after the option
  expect([...shown.el.querySelectorAll("[data-chat-header] ~ [role=group]")].map((g) => g.getAttribute("aria-label"))).toEqual([
    "Mode",
    "Model",
  ]);
  expect(shown.el.querySelectorAll("[data-chat-announcer]")).toHaveLength(2);
  look("empty");

  /* the reader sends with Enter; the agent works up to a permission request */
  box.focus();
  type(box, "Ship the fix");
  expect(press("Enter")).toBe(false);
  expect(box.value).toBe("");
  expect(at.requests).toEqual([
    { method: "session/prompt", params: { sessionId: SESSION, prompt: [{ type: "text", text: "Ship the fix" }] } },
  ]);
  frame();
  expect(textOf(action)).toBe("Stop");
  expect(status()).toBe("Working");
  expect(primaries(shown.el)).toEqual([]);
  at.update(thinks("The branch is behind. "));
  at.update(says("I will **rebase** and push.\n\n"));
  at.update(
    update({
      sessionUpdate: "plan",
      entries: [
        { content: "Rebase on main", priority: "high", status: "completed" },
        { content: "Push the branch", priority: "medium", status: "in_progress" },
        { content: "Open the pull request", priority: "low", status: "pending" },
      ],
    }),
  );
  at.update(
    update({
      sessionUpdate: "tool_call",
      toolCallId: "call_0",
      title: "Run `git rebase main`",
      kind: "execute",
      status: "pending",
      rawInput: { command: "git rebase main" },
    }),
  );
  at.update(
    update({
      sessionUpdate: "tool_call_update",
      toolCallId: "call_0",
      status: "completed",
      content: [{ type: "content", content: { type: "text", text: "Successfully rebased." } }],
    }),
  );
  at.update(update({ sessionUpdate: "session_info_update", title: "Ship the fix" }));
  at.update(
    update({ sessionUpdate: "usage_update", used: 53000, size: 200000, cost: { amount: 0.42, currency: "USD" } }),
  );
  let permission: unknown;
  void at.permission().then((response) => void (permission = response));
  await settle();
  frame();
  expect(rows()).toEqual(["message", "author", "thought", "message", "tool", "tool"]);
  expect(textOf($(shown.el, "h3[data-part=title]"))).toBe("Ship the fix");
  expect(status()).toBe("Needs you");
  expect(textOf($(shown.el, "[data-chat-header] [data-part=plan]"))).toContain("1 of 3 steps done");
  expect(textOf($(shown.el, "[data-chat-header] [data-part=usage]"))).toContain("53,000 of 200,000 tokens");
  expect(textOf($(shown.el, "[data-role=user] [data-part=body]"))).toBe("Ship the fix");
  expect(textOf($(shown.el, "[data-item=author]"))).toBe("Claude");
  expect($(shown.el, "[data-role=agent] strong").textContent).toBe("rebase");
  const [question] = openIds(at.chat.get());
  const asking = card(shown.el, question);
  // the question sits in the tool it is about, and its first answer is the chat's one primary button
  expect(asking.closest("[data-tool]")!.getAttribute("data-status")).toBe("blocked");
  expect([...asking.querySelectorAll("button")].map(textOf)).toEqual(["Allow", "Always allow (remembered)", "Reject"]);
  expect(primaries(shown.el)).toEqual([button(asking, "Allow")]);
  expect(textOf($(shown.el, "[data-chat-attention] p"))).toBe("Waiting on you: Run `git push --force`");
  expect(textOf($(shown.el, "[data-chat-attention] button"))).toBe("Show the question");
  expect(textOf($(shown.el, "footer details summary"))).toContain("Running: Push the branch");
  expect(said("assertive")).toEqual(["Agent asks: Run `git push --force`"]);
  expect(said("polite")).toEqual([]);
  // nothing moved the reader's focus
  expect(document.activeElement).toBe(box);
  look("permission open");

  /* the reader opens the tool's input, then allows: the answer is the ACP response, the detail stays open */
  const input = $<HTMLDetailsElement>(asking.closest("[data-tool]")!, "details details");
  act(() => void (input.open = true));
  wait();
  click(button(asking, "Allow"));
  await settle();
  expect(permission).toEqual({ outcome: { outcome: "selected", optionId: "allow" } });
  frame(2);
  await settle();
  expect(card(shown.el, question).dataset.status).toBe("done");
  expect(textOf($(card(shown.el, question), "[data-part=outcome]"))).toContain("Allow");
  expect($(card(shown.el, question).closest("[data-tool]")!, "details details")).toBe(input);
  expect(input.open).toBe(true);
  expect(shown.el.querySelector("[data-chat-attention]")).toBeNull();
  expect(status()).toBe("Working");
  // the last question was answered from inside its card: focus goes to the composer
  expect(document.activeElement).toBe(box);
  look("permission answered");

  /* a form: a mistake is shown under its field, a second try is sent */
  let form: unknown;
  void at.elicit(FORM).then((response) => void (form = response));
  await settle();
  frame();
  const [formId] = openIds(at.chat.get());
  const formCard = card(shown.el, formId);
  expect(textOf($(formCard, "[data-part=title]"))).toBe("Which branch should this go to?");
  const branch = $<HTMLInputElement>(formCard, "input:not([type=checkbox])");
  const draft = $<HTMLInputElement>(formCard, "input[type=checkbox]");
  expect(branch.required || branch.getAttribute("aria-required") === "true").toBe(true);
  expect(draft.getAttribute("role")).toBe("switch");
  expect(draft.checked).toBe(false);
  expect(primaries(shown.el)).toEqual([button(formCard, "Send answer")]);
  wait();
  click(button(formCard, "Send answer"));
  // the messages are drawn, then focus goes to the first field that has one
  frame(2);
  expect(form).toBeUndefined();
  expect(textOf($(formCard, "[data-part=error]"))).toContain("Enter");
  expect(branch.getAttribute("aria-invalid")).toBe("true");
  expect(document.activeElement).toBe(branch);
  look("form mistaken");
  type(branch, "release/1.4");
  // the mistake goes as soon as the field is changed; the field is the same field
  expect(formCard.querySelector("[data-part=error]")).toBeNull();
  expect($(formCard, "input:not([type=checkbox])")).toBe(branch);
  expect(branch.value).toBe("release/1.4");
  click(draft);
  expect(draft.checked).toBe(true);
  wait();
  click(button(formCard, "Send answer"));
  await settle();
  expect(form).toEqual({ action: "accept", content: { branch: "release/1.4", draft: true } });
  frame(2);
  await settle();
  expect(card(shown.el, formId).dataset.status).toBe("done");
  expect(document.activeElement).toBe(box);
  look("form answered");

  /* a yes or no, and a page to open */
  let confirm: unknown;
  void at.elicit(CONFIRM).then((response) => void (confirm = response));
  await settle();
  frame();
  const [confirmId] = openIds(at.chat.get());
  expect([...card(shown.el, confirmId).querySelectorAll("button")].map(textOf)).toEqual(["Confirm", "Decline"]);
  wait();
  click(button(card(shown.el, confirmId), "Decline"));
  await settle();
  expect(confirm).toEqual({ action: "decline" });
  frame(2);
  await settle();
  expect(card(shown.el, confirmId).dataset.outcome).toBe("declined");

  let page: unknown;
  void at.elicit(PAGE).then((response) => void (page = response));
  await settle();
  frame();
  const [pageId] = openIds(at.chat.get());
  expect(textOf($(card(shown.el, pageId), "[data-part=url]"))).toContain("example.com");
  look("page offered");
  wait();
  click(button(card(shown.el, pageId), "Open example.com in your browser"));
  await settle();
  expect(at.opened).toEqual(["https://example.com/authorize?state=abc"]);
  expect(page).toEqual({ action: "accept" });
  frame(2);
  await settle();
  // the page is open and has not reported back: nothing waits on the reader, and the card says so
  expect(card(shown.el, pageId).dataset.outcome).toBe("awaiting");
  expect(shown.el.querySelector("[data-chat-attention]")).toBeNull();
  look("page opened");
  at.chat.elicitationComplete({ elicitationId: "elic_42" } as Parameters<AcpChat["elicitationComplete"]>[0]);
  frame();
  expect(card(shown.el, pageId).dataset.outcome).toBe("answered");

  /* the turn ends */
  at.update(says("Pushed. The pull request is open."));
  at.end();
  await settle();
  frame();
  expect(textOf(action)).toBe("Send");
  expect($(shown.el, "[data-part=action]")).toBe(action);
  expect(status()).toBe("Ready");
  expect(primaries(shown.el)).toEqual([action]);
  expect(said("polite")).toEqual(["Page finished: Sign in to the registry", "Agent finished. Pushed."]);
  // the three questions that were not about a tool stand in the transcript; the one that was, in its tool
  expect(rows()).toEqual([
    "message",
    "author",
    "thought",
    "message",
    "tool",
    "tool",
    "question",
    "question",
    "question",
    "message",
  ]);
  look("turn over");
  return seen;
}

describe("a whole session", () => {
  it.each(SHELLS)("is drawn and answered: %s", async (shell) => {
    await play(shell);
  });

  it("is the same page in both shells, element for element, at every point", async () => {
    const react = await play("react");
    cleanups.splice(0).forEach((fn) => fn());
    document.body.innerHTML = "";
    const svelte = await play("svelte");
    expect(Object.keys(react)).toEqual(Object.keys(svelte));
    for (const name of Object.keys(react)) {
      expect(react[name].length, name).toBeGreaterThan(40);
      expect(svelte[name], name).toEqual(react[name]);
    }
  });
});

/* ── a chat on a connection: what the reader does reaches the agent as ACP ── */

/** A chat on a connection, mounted, with a turn in flight. */
function begin(shell: Shell, options?: { strict?: boolean }) {
  const at = connect();
  let reads = 0;
  let renders = 0;
  const shown = mountStore(
    shell,
    { wired: at.wired, label: "Chat", onRead: () => reads++, onRender: () => renders++ },
    options,
  );
  void at.wired.onSubmit("Go");
  at.update(says("On it. "));
  frame();
  return {
    at,
    shown,
    el: shown.el,
    box: $<HTMLTextAreaElement>(shown.el, "textarea"),
    action: $<HTMLButtonElement>(shown.el, "[data-part=action]"),
    reads: () => reads,
    renders: () => renders,
    /** Opens a question the way the agent does, and gives what its request is answered with. */
    async ask(kind: "permission" | "form" | "confirm" | "page") {
      const answer: { response?: unknown } = {};
      const request =
        kind === "permission" ? at.permission() : at.elicit({ form: FORM, confirm: CONFIRM, page: PAGE }[kind]);
      void request.then((response) => void (answer.response = response));
      await settle();
      frame();
      const ids = openIds(at.chat.get());
      return { answer, id: ids[ids.length - 1] };
    },
  };
}

/** Each kind of question, how a reader answers it, and the ACP response its request must get. */
const ANSWERS = [
  {
    kind: "permission" as const,
    name: "a permission request, rejected",
    press: "Reject",
    // from the first control of the card to the one to press
    tabs: 2,
    response: { outcome: { outcome: "selected", optionId: "reject" } },
  },
  {
    kind: "form" as const,
    name: "a form, filled in",
    press: "Send answer",
    tabs: 2,
    response: { action: "accept", content: { branch: "main", draft: true } },
  },
  {
    kind: "confirm" as const,
    name: "a yes or no, confirmed",
    press: "Confirm",
    tabs: 0,
    response: { action: "accept", content: {} },
  },
  {
    kind: "page" as const,
    name: "a page to open",
    press: "Open example.com in your browser",
    tabs: 0,
    response: { action: "accept" },
  },
];

describe.each(SHELLS)("answering over ACP: %s", (shell) => {
  it.each(ANSWERS)("$name, with the mouse", async ({ kind, press: name, response }) => {
    const on = begin(shell);
    const { answer, id } = await on.ask(kind);
    const asking = card(on.el, id);
    if (kind === "form") {
      type($<HTMLInputElement>(asking, "input:not([type=checkbox])"), "main");
      click($<HTMLInputElement>(asking, "input[type=checkbox]"));
    }
    // a press that lands as the card appears is nobody's answer
    click(button(asking, name));
    await settle();
    expect(answer.response).toBeUndefined();
    wait();
    click(button(asking, name));
    await settle();
    expect(answer.response).toEqual(response);
    frame(2);
    await settle();
    expect(card(on.el, id).dataset.status).not.toBe("blocked");
    if (kind === "page") expect(on.at.opened).toEqual([PAGE.url]);
    // answered from inside the card, and nothing else waits: focus is in the composer, not on nothing
    expect(document.activeElement).toBe(on.box);
  });

  it.each(ANSWERS)("$name, with the keyboard only", async ({ kind, press: name, tabs, response }) => {
    const on = begin(shell);
    on.box.focus();
    const { answer, id } = await on.ask(kind);
    wait();
    // a question never takes the focus: the reader goes to it, here from the row that says it is waiting
    expect(document.activeElement).toBe(on.box);
    const show = button(on.el, "Show the question");
    for (let i = 0; i < 4 && document.activeElement !== show; i++) tab(true);
    expect(document.activeElement).toBe(show);
    activate();
    frame(2);
    const asking = card(on.el, id);
    expect(asking.contains(document.activeElement)).toBe(true);
    if (kind === "form") {
      // the first control of a form is its first field
      expect(document.activeElement).toBe($(asking, "input:not([type=checkbox])"));
      type(document.activeElement as HTMLInputElement, "main");
      // Enter in a field is not an answer by accident: the reader goes on to the switch and sets it with Space
      tab();
      expect((document.activeElement as HTMLInputElement).type).toBe("checkbox");
      activate(" ");
      tab();
    } else for (let i = 0; i < tabs; i++) tab();
    expect(document.activeElement).toBe(button(asking, name));
    // a key that is held down answers nothing
    press(kind === "permission" ? " " : "Enter", { repeat: true });
    await settle();
    expect(answer.response).toBeUndefined();
    activate(kind === "permission" ? " " : "Enter");
    await settle();
    expect(answer.response).toEqual(response);
    frame(2);
    await settle();
    expect(card(on.el, id).dataset.status).not.toBe("blocked");
    expect(document.activeElement).toBe(on.box);
  });

  it("answers the oldest of two questions first, and moves on to the next one", async () => {
    const on = begin(shell);
    const first = await on.ask("permission");
    const second = await on.ask("confirm");
    // one primary button in the whole chat: the oldest question's
    expect(primaries(on.el)).toEqual([button(card(on.el, first.id), "Allow")]);
    expect(textOf($(on.el, "[data-chat-attention] p"))).toBe("Waiting on you +1 more: Run `git push --force`");
    wait();
    click(button(card(on.el, first.id), "Allow"));
    await settle();
    frame(2);
    await settle();
    expect(first.answer.response).toEqual({ outcome: { outcome: "selected", optionId: "allow" } });
    expect(second.answer.response).toBeUndefined();
    // focus is on the question that is left, and that one is primary now
    const next = card(on.el, second.id);
    expect(next.contains(document.activeElement)).toBe(true);
    expect(primaries(on.el)).toEqual([button(next, "Confirm")]);
    wait();
    activate();
    await settle();
    expect(second.answer.response).toEqual({ action: "accept", content: {} });
  });

  it("Stop during a turn with a permission open answers it cancelled, and tells the agent", async () => {
    const on = begin(shell);
    const { answer, id } = await on.ask("permission");
    expect(textOf(on.action)).toBe("Stop");
    wait();
    click(on.action);
    await settle();
    expect(answer.response).toEqual({ outcome: { outcome: "cancelled" } });
    expect(on.at.notes).toEqual([{ method: "session/cancel", params: { sessionId: SESSION } }]);
    frame();
    expect(card(on.el, id).dataset.outcome).toBe("cancelled");
    expect(on.el.querySelector("[data-chat-attention]")).toBeNull();
    // the turn is over when the agent says so: until then the button stays Stop, the same button, with the focus
    expect(textOf(on.action)).toBe("Stop");
    on.at.end("cancelled");
    await settle();
    frame();
    expect($(on.el, "[data-part=action]")).toBe(on.action);
    expect(textOf(on.action)).toBe("Send");
    expect(document.activeElement).toBe(on.action);
  });

  it("Stop with the keyboard: the button that sent is the button that stops, and a held key does not", async () => {
    const at = connect();
    const shown = mountStore(shell, { wired: at.wired, label: "Chat" });
    const box = $<HTMLTextAreaElement>(shown.el, "textarea");
    const action = $<HTMLButtonElement>(shown.el, "[data-part=action]");
    box.focus();
    type(box, "Go");
    tab();
    expect(document.activeElement).toBe(action);
    activate();
    frame();
    expect(at.requests).toHaveLength(1);
    expect(textOf(action)).toBe("Stop");
    expect(document.activeElement).toBe(action);
    // the same press, still going: not a Stop
    activate();
    expect(at.notes).toEqual([]);
    wait();
    press("Enter", { repeat: true });
    expect(at.notes).toEqual([]);
    activate();
    expect(at.notes).toEqual([{ method: "session/cancel", params: { sessionId: SESSION } }]);
  });

  it("a choice in a header menu is sent to the agent, and shown at once", async () => {
    const on = begin(shell);
    const mode = $(on.el, "[role=group][aria-label=Mode]");
    const trigger = $(mode, "button[aria-haspopup=menu]");
    expect(textOf(trigger)).toBe("Ask first");
    click(trigger);
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    click($(mode, "[role=menu] [data-id=code]"));
    await settle();
    expect(on.at.requests[on.at.requests.length - 1]).toEqual({
      method: "session/set_config_option",
      params: { sessionId: SESSION, configId: "mode", value: "code" },
    });
    frame();
    expect(textOf(trigger)).toBe("Write code");
    expect(textOf($(on.el, "[role=group][aria-label=Model] button[aria-haspopup=menu]"))).toBe("Large");
  });
});

/** What is left listening after a component has gone, as "where:event" lines. */
const leftListening = () =>
  page.listeners.map(({ target, type: event }) => {
    const where =
      target === window
        ? "window"
        : target === document
          ? "document"
          : target instanceof Element
            ? `${target.isConnected ? "" : "detached "}<${target.localName}${target.getAttribute("data-part") ? ` data-part=${target.getAttribute("data-part")}` : ""}>`
            : Object.prototype.toString.call(target);
    return `${where}:${event}`;
  });

describe.each(SHELLS)("a chat that goes away: %s", (shell) => {
  it.each(["a question open", "a turn running", "nothing going on"] as const)(
    "unmounted with %s, it leaves no listener, timer, frame or observer",
    async (point) => {
      const live = new Map<unknown, string>();
      for (const name of ["setTimeout", "requestAnimationFrame", "setInterval", "setImmediate", "requestIdleCallback"] as const) {
        if (typeof globalThis[name] !== "function") continue;
        const real = globalThis[name] as (...args: unknown[]) => unknown;
        (globalThis as Record<string, unknown>)[name] = (...args: unknown[]) => {
          const fn = args[0] as () => void;
          let id: unknown;
          args[0] = () => {
            live.delete(id);
            fn();
          };
          id = real(...args);
          live.set(id, `${name} ${new Error().stack!.split("\n").slice(2, 7).join(" | ")}`);
          return id;
        };
      }
      for (const name of ["clearTimeout", "cancelAnimationFrame", "clearInterval", "clearImmediate", "cancelIdleCallback"] as const) {
        if (typeof globalThis[name] !== "function") continue;
        const real = globalThis[name] as (id: unknown) => void;
        (globalThis as Record<string, unknown>)[name] = (id: unknown) => {
          live.delete(id);
          real(id);
        };
      }
      const on = begin(shell);
      if (point === "a question open") {
        await on.ask("permission");
        await on.ask("form");
        // the reader is in the form, and has sent it with a mistake
        wait();
        const [, formId] = openIds(on.at.chat.get());
        click(button(card(on.el, formId), "Send answer"));
      }
      if (point === "nothing going on") {
        on.at.end();
        await settle();
        frame();
      }
      // the spies see what a chat holds while it is there
      expect(on.at.listening()).toBe(1);
      expect(page.observers.size).toBeGreaterThan(0);
      expect(page.listeners.length).toBeGreaterThan(5);
      // in flight when it goes: a change that is not drawn yet, and a copy button showing its tick
      const copy = on.el.querySelector<HTMLElement>("[data-copy]");
      if (copy) click(copy);
      on.at.update(says("More. "));
      expect(vi.getTimerCount()).toBeGreaterThan(0);
      const before = vi.getTimerCount();
      on.shown.unmount();
      await settle();
      console.info("TIMERS", shell, point, before, vi.getTimerCount(), [...live.values()]);
      expect(on.at.listening()).toBe(0);
      expect(vi.getTimerCount()).toBe(0);
      expect(page.observers.size).toBe(0);
      expect(leftListening()).toEqual([]);
      // the store goes on without it
      expect(() => on.at.update(says("Nobody reads this."))).not.toThrow();
      expect(vi.getTimerCount()).toBe(0);
    },
  );
});
