// @vitest-environment jsdom
// The chat components mounted in both shells, with identical expectations: the bindings that read a store, the
// thread, a question on its own, the plan, the composer, and a whole chat driven by an ACP session.
import { act, StrictMode, useEffect, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { createRawSnippet, flushSync, mount, unmount } from "svelte";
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
  type ChatQuestion as Question,
  type ChatState,
} from "../src/core/chat/chat-model";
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

import { appendFileSync } from "node:fs";
const OUT = "/tmp/claude-0/s/103567674444/scratchpad/work/C4-review/probe.log";
const out = (...args: unknown[]) => appendFileSync(OUT, args.map((a) => (typeof a === "string" ? a : JSON.stringify(a))).join(" ") + "\n");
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
/**
 * Listeners added and not yet removed, observers still observing, timers and animation frames still to come: a
 * component that is gone must have none of them.
 */
const page = {
  listeners: [] as Heard[],
  observers: new Set<object>(),
  /** Timers and frames that have neither run nor been cancelled, by handle, each with the call that asked for it. */
  timers: new Map<unknown, string>(),
  watching: false,
};
/** The timers and frames the page's own code is still waiting for. */
const waiting = () => [...page.timers.values()];
const TIMERS = [
  ["setTimeout", "clearTimeout"],
  ["setInterval", "clearInterval"],
  ["requestAnimationFrame", "cancelAnimationFrame"],
] as const;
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
  page.timers = new Map();
  page.watching = false;

  // over the fake clock: who is waiting for a timer or a frame, and for which
  const scope = globalThis as unknown as Record<string, (...args: unknown[]) => unknown>;
  for (const [set, clear] of TIMERS) {
    const start = scope[set];
    const stop = scope[clear];
    scope[set] = (fn, ...rest) => {
      const from = new Error().stack?.split("\n")[2] ?? "";
      let handle: unknown;
      handle = start(
        (...args: unknown[]) => {
          if (set !== "setInterval") page.timers.delete(handle);
          return (fn as (...args: unknown[]) => unknown)(...args);
        },
        ...rest,
      );
      // jsdom keeps house with timers of its own (the selection, where focus goes): they are not the page's
      if (!from.includes("node_modules/jsdom/")) page.timers.set(handle, `${set} ${from.trim()}`);
      return handle;
    };
    scope[clear] = (handle) => {
      page.timers.delete(handle);
      return stop(handle);
    };
  }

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
  const said: string[] = [];
  if (errors.mock.calls.length + warnings.mock.calls.length) out("CONSOLE", JSON.stringify([...errors.mock.calls, ...warnings.mock.calls].map((c) => String(c[0]).slice(0, 300))));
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
  const props = { component, initial: initial as Record<string, unknown> };
  const instance = mount(ChatHost, { target: el, props }) as { set(next: Partial<P>): void };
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

/** Props as both shells take them: the React spelling, with `className` handed to Svelte under its own name. */
const forSvelte = <P extends { className?: string }>(props: P) => {
  if (!("className" in props)) return props;
  const { className, ...rest } = props;
  return { ...rest, class: className };
};
/** A Svelte component mounted with the props of its React twin. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function twin<P extends { className?: string }>(component: any, props: P): Mounted<P> {
  const at = svelte<object>(component, forSvelte(props));
  return { ...at, set: (next) => at.set(forSvelte(next)) };
}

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
    : twin(SvelteChat, props);
const mountThread = (shell: Shell, props: ChatThreadProps, options?: { strict?: boolean }): Mounted<ChatThreadProps> =>
  shell === "react"
    ? react((p: ChatThreadProps) => <ChatThread {...p} />, props, options)
    : twin(SvelteChatThread, props);
const mountQuestion = (shell: Shell, props: ChatQuestionProps): Mounted<ChatQuestionProps> =>
  shell === "react" ? react((p: ChatQuestionProps) => <ChatQuestion {...p} />, props) : twin(SvelteChatQuestion, props);
const mountComposer = (shell: Shell, props: ChatComposerProps): Mounted<ChatComposerProps> =>
  shell === "react" ? react((p: ChatComposerProps) => <ChatComposer {...p} />, props) : twin(SvelteChatComposer, props);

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
  ].filter(
    (el) => !el.hasAttribute("disabled") && el.tabIndex >= 0 && !el.closest("details:not([open]) > :not(summary)"),
  );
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
        held.push(
          child.type === "checkbox" || child.type === "radio" ? `{checked=${child.checked}}` : `{value=${child.value}}`,
        );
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
  state.items
    .filter((item): item is Question => item.kind === "question" && item.status === "blocked")
    .map((q) => q.id);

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

/**
 * What each framework leaves on its own account: listeners it puts on single elements, which go with the element,
 * and Svelte's one listener for forms that are reset, which it keeps for the page. Nothing of Billet's.
 */
const FRAMEWORKS_OWN: Record<Shell, string[]> = {
  react: [
    "detached <div>:scroll",
    "detached <textarea>:invalid",
    "detached <input>:invalid",
    "detached <details>:toggle",
  ],
  svelte: ["detached <div>:scroll", "detached <textarea>:input", "document:reset"],
};
/** What is left listening that is not the framework's own. */
const leftBehind = (shell: Shell) => leftListening().filter((line) => !FRAMEWORKS_OWN[shell].includes(line));

/* ───────────── probes ───────────── */
describe.each(SHELLS)("PROBE stop twice over ACP: %s", (shell) => {
  it("stop twice", async () => {
    const on = begin(shell);
    const { answer } = await on.ask("permission");
    wait();
    click(on.action);
    wait();
    click(on.action);
    wait();
    click(on.action);
    await settle();
    out(shell, "cancel notes", on.at.notes.length, "permission", answer.response);
    on.at.end("cancelled");
    await settle();
    frame();
    out(shell, "after end: action", textOf(on.action), "notices", [...on.el.querySelectorAll("[data-item=notice]")].map(textOf));
  });
  it("Enter held in composer at chat level; Enter while running keeps text", async () => {
    const on = begin(shell);
    on.box.focus();
    type(on.box, "draft while running");
    const free = press("Enter");
    out(shell, "enter while running: default prevented", !free, "value", on.box.value, "prompts", on.at.requests.filter((r) => r.method === "session/prompt").length);
    on.at.end();
    await settle();
    frame();
    press("Enter", { repeat: true });
    out(shell, "held enter after turn end: prompts", on.at.requests.filter((r) => r.method === "session/prompt").length, on.box.value);
    press("Enter");
    out(shell, "enter: prompts", on.at.requests.filter((r) => r.method === "session/prompt").length, JSON.stringify(on.box.value));
  });
});

describe.each(SHELLS)("PROBE mount/unmount/mount same store: %s", (shell) => {
  it("again", async () => {
    const at = connect();
    void at.wired.onSubmit("Go");
    at.update(says("Hi. "));
    let r: unknown;
    void at.permission().then((x) => void (r = x));
    await settle();
    const a = mountStore(shell, { wired: at.wired, label: "Chat" });
    frame();
    a.unmount();
    await settle();
    out(shell, "after first unmount listening", at.listening(), waiting().length, page.observers.size, leftBehind(shell));
    const b = mountStore(shell, { wired: at.wired, label: "Chat" });
    frame();
    wait();
    const [id] = openIds(at.chat.get());
    click(button(card(b.el, id), "Allow"));
    await settle();
    out(shell, "second mount answers", r, "announcers", b.el.querySelectorAll("[data-chat-announcer]").length, "said", [...b.el.querySelectorAll("[data-chat-announcer] > *")].map(textOf));
    b.unmount();
    await settle();
    out(shell, "after second unmount", at.listening(), waiting().length, page.observers.size, leftBehind(shell));
  });
});

describe.each(SHELLS)("PROBE thread alone: %s", (shell) => {
  it("ChatThread props after mount; label; empty", () => {
    const state = say(running(), "Text.");
    const at = mountThread(shell, { items: state.items, turn: "running", onAnswer: nothing, label: "Transcript", className: "p-2" });
    const list = $(at.el, "ol[data-chat]");
    out(shell, "ol attrs", [...list.attributes].map((a) => `${a.name}=${a.value}`).join(" | "));
    at.set({ label: "Other", className: "p-4", agent: { name: "Zed" }, level: 5 });
    out(shell, "same ol", $(at.el, "ol[data-chat]") === list, list.getAttribute("aria-label"), list.className, textOf($(at.el, "[data-item=author]")));
    at.set({ items: [], empty: "Nothing here" });
    out(shell, "empty", textOf($(at.el, "ol[data-chat]")), "wrapper", at.el.firstElementChild?.outerHTML.slice(0, 80));
  });
  it("ChatQuestion with tool; class; primary", () => {
    const { state, id, toolId } = (() => {
      let s = say(running(), "Text.");
      s = upsertTool(s, { toolCallId: "call_1", title: "Run the tests", toolKind: "execute", status: "running" });
      const toolId = lastId(s);
      s = openQuestion(s, { title: "Run the tests", ask: { type: "options", options: ALLOW }, toolId, turn: 1 });
      return { state: s, toolId, id: lastId(s) };
    })();
    const q = state.items.find((i) => i.id === id) as Question;
    const tool = state.items.find((i) => i.id === toolId) as never;
    const at = mountQuestion(shell, { question: q, onAnswer: nothing, tool, primary: true, className: "mt-4" });
    out(shell, "question html", at.el.innerHTML.replace(/<svg.*?<\/svg>/g, "<svg/>").slice(0, 600));
  });
});
