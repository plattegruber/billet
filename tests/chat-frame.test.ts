// @vitest-environment jsdom
// The frame around a transcript: what a chat says about itself, the header, the row and the buttons that take the
// reader to a question, and what is said aloud. Views are read as VNodes; controllers run on a real jsdom page.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { flushSync, mount as mountSvelte, unmount } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";
import {
  ANNOUNCE_MS,
  CHAT,
  attachAnnouncer,
  attachJump,
  chatAnnouncements,
  chatAnswered,
  chatAttention,
  chatFrames,
  chatHeader,
  chatHold,
  chatJump,
  chatOpened,
  chatOptionMenus,
  chatSent,
  chatSummary,
  followChat,
  followQuestion,
  HIDDEN_FRAME_MS,
  questionInView,
  type ChatAnnouncement,
  type ChatSource,
} from "../src/core/chat/chat";
import { createAcpChat } from "../src/core/chat/acp-chat";
import {
  addNotice,
  appendChunk,
  createChatState,
  endTurn,
  openQuestion,
  setPlan,
  settleQuestion,
  startTurn,
  upsertTool,
  type ChatOption,
  type ChatState,
} from "../src/core/chat/chat-model";
import { chatThread, questionCard, questionControl } from "../src/core/chat/chat-thread";
import { attachFollow } from "../src/core/ui/follow";
import type { SchemaField } from "../src/core/ui/schema-fields";
import { h, toHtml, type VChild, type VNode } from "../src/core/vnode";
import { render } from "../src/react/view";
import View from "../src/svelte/View.svelte";
import { reactive } from "./fixtures/props.svelte";

/* ── reading a VNode tree ── */

function all(root: VChild | null, test: (node: VNode) => boolean, out: VNode[] = []): VNode[] {
  if (root === null || typeof root === "string") return out;
  if (test(root)) out.push(root);
  for (const child of root.children) all(child, test, out);
  return out;
}
const one = (root: VChild | null, test: (node: VNode) => boolean): VNode => {
  const found = all(root, test);
  expect(found.length, "exactly one match").toBe(1);
  return found[0];
};
const attr = (name: string, value?: string) => (node: VNode) =>
  value === undefined ? name in node.attrs : node.attrs[name] === value;
const text = (node: VChild | null): string =>
  node === null ? "" : typeof node === "string" ? node : node.children.map(text).join("");
const classes = (node: VNode) => String(node.attrs.class ?? "").split(/\s+/);
const moving = (root: VChild | null) =>
  all(root, (node) => classes(node).some((name) => /^(animate-(?!enter$)|tx-belt$)/.test(name)));

/* ── states ── */

const allow = [
  { id: "yes", label: "Allow", intent: "allow" as const },
  { id: "no", label: "Reject", intent: "reject" as const },
];
const nameField: SchemaField = { type: "text", key: "name", label: "Branch name", required: true };
const say = (state: ChatState, words: string, messageId = "m") =>
  appendChunk(state, "agent", { type: "text", text: words }, { messageId });
const ask = (state: ChatState, title: string) =>
  openQuestion(state, { title, ask: { type: "options", options: allow } });
const lastId = (state: ChatState) => state.items[state.items.length - 1].id;
const running = () => startTurn(createChatState(), 1, [{ type: "text", text: "Go" }]);
const finish = (state: ChatState, turn = 1) => endTurn(state, turn, { kind: "stop", reason: "end_turn" });
const BIDI = "‮";

/* ── the summary ── */

describe("chatSummary", () => {
  it.each<[string, ChatState, string, string]>([
    ["a new chat", createChatState(), "idle", "Ready"],
    ["a turn in flight", running(), "running", "Working"],
    ["a turn that ended", finish(say(running(), "Done.")), "idle", "Ready"],
    ["a turn that failed", endTurn(running(), 1, { kind: "error", message: "Connection reset" }), "failed", "Failed"],
    ["a question during a turn", ask(running(), "Allow?"), "blocked", "Needs you"],
    ["a question outside any turn", ask(createChatState(), "Allow?"), "blocked", "Needs you"],
    [
      "a question after a failure",
      ask(endTurn(running(), 1, { kind: "error", message: "Connection reset" }), "Retry?"),
      "blocked",
      "Needs you",
    ],
  ])("says how %s stands", (_name, state, status, label) => {
    const summary = chatSummary(state);
    expect(summary.status).toBe(status);
    expect(summary.label).toBe(label);
  });

  it("falls back to idle for a turn status nobody defined", () => {
    expect(chatSummary({ ...createChatState(), turn: "exploded" as never })).toMatchObject({
      status: "idle",
      label: "Ready",
    });
  });

  it("counts the open questions and names the oldest", () => {
    let state = ask(running(), "Allow the first?");
    const first = lastId(state);
    state = ask(state, "Allow the second?");
    const second = lastId(state);
    state = openQuestion(state, {
      title: "Sign in",
      ask: { type: "url", url: "https://example.com", host: "example.com" },
    });
    const page = lastId(state);
    expect(chatSummary(state)).toMatchObject({
      questions: 3,
      oldestQuestionId: first,
      oldestQuestionTitle: "Allow the first?",
    });
    state = settleQuestion(state, first, "answered", { type: "option", optionId: "yes" });
    expect(chatSummary(state)).toMatchObject({ questions: 2, oldestQuestionId: second });
    // a page that was opened is not waiting on the reader
    state = settleQuestion(state, page, "awaiting", { type: "accept" });
    state = settleQuestion(state, second, "withdrawn");
    expect(chatSummary(state)).toMatchObject({
      status: "running",
      questions: 0,
      oldestQuestionId: null,
      oldestQuestionTitle: null,
    });
  });

  it.each<[number, number, string | null, string | null]>([
    [0, 200_000, "neutral", "0%"],
    [84_000, 200_000, "neutral", "42%"],
    [159_999, 200_000, "neutral", "80%"],
    [160_000, 200_000, "warn", "80%"],
    [189_999, 200_000, "warn", "95%"],
    [190_000, 200_000, "fail", "95%"],
    [250_000, 200_000, "fail", "100%"],
    [10, 0, null, null],
    [10, Number.NaN, null, null],
    [10, -5, null, null],
    [Number.NaN, 100, "neutral", "0%"],
  ])("reads the context as %d of %d: tone %s, %s", (used, size, tone, valueLabel) => {
    const { usage } = chatSummary({ ...createChatState(), usage: { used, size } });
    if (tone === null) return expect(usage).toBeNull();
    expect(usage).toMatchObject({ tone, valueLabel });
    expect(usage!.value).toBeGreaterThanOrEqual(0);
    expect(usage!.value).toBeLessThanOrEqual(1);
  });

  it("says the usage in words, with the cost when there is one", () => {
    expect(chatSummary({ ...createChatState(), usage: { used: 84_000, size: 200_000, cost: "$0.42" } }).usage).toEqual({
      value: 0.42,
      valueLabel: "42%",
      tone: "neutral",
      detail: "84,000 of 200,000 tokens",
      cost: "$0.42",
    });
    expect(chatSummary(createChatState()).usage).toBeNull();
    expect(chatSummary({ ...createChatState(), usage: { used: 1, size: 2 } }).usage).not.toHaveProperty("cost");
  });

  it("says how far the plan is", () => {
    const state = setPlan(running(), [
      { title: "Read the code", status: "done" },
      { title: "Write the fix", status: "running" },
      { title: "Run the tests", status: "queued" },
    ]);
    expect(chatSummary(state).plan).toEqual({ done: 1, total: 3, current: "Write the fix" });
    expect(chatSummary(setPlan(state, [])).plan).toBeNull();
    expect(chatSummary(setPlan(state, null)).plan).toBeNull();
    expect(chatSummary(setPlan(state, [{ title: "Only", status: "done" }])).plan).toEqual({ done: 1, total: 1 });
  });

  it("writes out marks that would reorder what the agent supplied, and keeps each to one line", () => {
    let state: ChatState = {
      ...running(),
      title: `Fix ${BIDI}the login`,
      usage: { used: 1, size: 2, cost: `$1${BIDI}0` },
    };
    state = setPlan(state, [{ title: `Step ${BIDI}one\nand more`, status: "running" }]);
    state = ask(state, `Allow ${BIDI}gnp.exe?\n\nReally`);
    const summary = chatSummary(state);
    expect(summary.title).toBe("Fix <U+202E>the login");
    expect(summary.usage!.cost).toBe("$1<U+202E>0");
    expect(summary.plan!.current).toBe("Step <U+202E>one and more");
    expect(summary.oldestQuestionTitle).toBe("Allow <U+202E>gnp.exe? Really");
    expect(JSON.stringify(summary)).not.toContain(BIDI);
  });

  it("gives the same object for the same state, so what is drawn from it need not be drawn again", () => {
    const state = ask(running(), "Allow?");
    expect(chatSummary(state)).toBe(chatSummary(state));
    expect(chatSummary({ ...state })).not.toBe(chatSummary(state));
    expect(chatSummary({ ...state })).toEqual(chatSummary(state));
  });

  it("lives with a state that holds anything", () => {
    const odd = { ...createChatState(), items: [null, 7, { kind: "question" }], plan: "x", usage: "y", title: 5 };
    expect(() => chatSummary(odd as unknown as ChatState)).not.toThrow();
    expect(() => chatSummary({ ...createChatState(), items: undefined } as unknown as ChatState)).not.toThrow();
  });
});

/* ── the header ── */

describe("chatHeader", () => {
  const full = (): ChatState => ({
    ...setPlan(running(), [
      { title: "Read", status: "done" },
      { title: "Write", status: "running" },
    ]),
    usage: { used: 84_000, size: 200_000, cost: "$0.42" },
  });

  it("draws the lamp with its word, the plan count and the usage, each under its own name", () => {
    const view = chatHeader(chatSummary(full()));
    expect(view.attrs["data-chat-header"]).toBe("");
    expect(view.children.map((child) => (child as VNode).attrs["data-part"])).toEqual(["status", "plan", "usage"]);
    expect(view.children.map((child) => (child as VNode).key)).toEqual(["status", "plan", "usage"]);
    expect(text(one(view, attr("data-part", "status")))).toBe("Working");
    expect(text(one(view, attr("data-part", "plan")))).toBe("Plan1 / 21 of 2 steps done");
    const gauge = one(view, attr("role", "meter"));
    expect(gauge.attrs).toMatchObject({ "aria-label": "Context used", "aria-valuenow": 42 });
    expect(text(one(view, attr("data-part", "value")))).toBe("42%");
    expect(text(one(view, attr("data-part", "cost")))).toBe("$0.42");
    expect(text(one(view, attr("data-part", "usage")))).toContain("42% of the context used: 84,000 of 200,000 tokens");
    // no heading, no live region, nothing to press: the header only shows
    expect(all(view, (node) => /^h\d$/.test(node.tag) || "aria-live" in node.attrs || node.tag === "button")).toEqual(
      [],
    );
  });

  it("leaves out what is not known", () => {
    const view = chatHeader(chatSummary(createChatState()));
    expect(view.children.filter(Boolean).map((child) => (child as VNode).attrs["data-part"])).toEqual(["status"]);
    expect(text(view)).toBe("Ready");
  });

  it.each<[string, ChatState, number]>([
    ["nothing runs", createChatState(), 0],
    ["a turn runs", running(), 1],
    ["a turn runs but the reader is waited on", ask(running(), "Allow?"), 0],
    ["a turn ended", finish(say(running(), "Done.")), 0],
    ["a turn failed", endTurn(running(), 1, { kind: "error", message: "Connection reset" }), 0],
    ["a question is open outside any turn", ask(createChatState(), "Allow?"), 0],
  ])("moves only while a turn is working: %s", (_name, state, count) => {
    const view = chatHeader(chatSummary({ ...state, usage: { used: 199_000, size: 200_000 } }));
    expect(moving(view)).toHaveLength(count);
  });

  it("marks a context that is nearly full with more than a colour", () => {
    const at = (used: number) => chatHeader(chatSummary({ ...createChatState(), usage: { used, size: 100 } }));
    const quiet = at(50);
    expect(
      all(quiet, (node) => node.tag === "svg" && classes(node).some((name) => /^text-(warn|fail)$/.test(name))),
    ).toEqual([]);
    expect(classes(one(quiet, attr("role", "meter")))).toContain("text-ink");
    const near = at(85);
    expect(classes(one(near, attr("role", "meter")))).toContain("text-warn");
    expect(all(near, (node) => node.tag === "svg" && classes(node).includes("text-warn"))).toHaveLength(1);
    expect(text(one(near, attr("data-part", "usage")))).toContain("Context nearly full: 85% of the context used");
    const fullUp = at(99);
    expect(classes(one(fullUp, attr("role", "meter")))).toContain("text-fail");
    expect(text(one(fullUp, attr("data-part", "usage")))).toContain("Context full: 99% of the context used");
  });

  it("takes a class, and holds no raw markup", () => {
    const view = chatHeader(chatSummary({ ...full(), usage: { used: 1, size: 2, cost: "<b>$1</b>" } }), {
      class: "ml-2",
    });
    expect(classes(view)).toContain("ml-2");
    expect(toHtml(view)).toContain("&lt;b&gt;$1&lt;/b&gt;");
  });
});

describe("chatOptionMenus", () => {
  const options: ChatOption[] = [
    {
      id: "mode",
      label: "Mode",
      category: "mode",
      kind: "select",
      value: "code",
      choices: [
        { value: "ask", label: "Ask" },
        { value: "code", label: "Code" },
      ],
    },
    {
      id: "model",
      label: "Model",
      category: "model",
      kind: "select",
      value: "large",
      choices: [
        { value: "small", label: "Small", group: "Fast" },
        { value: "medium", label: "Medium", group: "Fast" },
        { value: "large", label: `La${BIDI}rge`, group: "Thorough" },
      ],
    },
    {
      id: "thinking",
      label: "Thinking",
      category: "thought_level",
      kind: "select",
      value: "a",
      choices: [{ value: "a", label: "A" }],
    },
    { id: "web", label: "Web access", category: "mode", kind: "toggle", value: true },
  ];

  it("offers the mode and the model as menus, the current choice ticked and named on the trigger", () => {
    expect(chatOptionMenus(options)).toEqual([
      {
        id: "mode",
        name: "Mode",
        label: "Code",
        items: [
          { id: "ask", label: "Ask", checked: false },
          { id: "code", label: "Code", checked: true },
        ],
      },
      {
        id: "model",
        name: "Model",
        label: "La<U+202E>rge",
        items: [
          { id: "small", label: "Small", checked: false },
          { id: "medium", label: "Medium", checked: false },
          { id: "large", label: "La<U+202E>rge", checked: true, separator: true },
        ],
      },
    ]);
  });

  it("names the trigger after the option when nothing is chosen, and lives with anything", () => {
    const loose = [{ ...options[0], value: "gone" }] as ChatOption[];
    expect(chatOptionMenus(loose)[0].label).toBe("Mode");
    expect(chatOptionMenus([])).toEqual([]);
    expect(chatOptionMenus(undefined as never)).toEqual([]);
    const odd = [null, { kind: "select", category: "mode" }, { ...options[0], choices: [null, { value: 5 }] }];
    expect(chatOptionMenus(odd as never)).toEqual([]);
    // a long name is cut on the trigger (the header has one line for it) and whole in the menu
    const wordy = "Claude Opus with the long context window and extended thinking";
    const long = [{ ...options[0], value: "ask", choices: [{ value: "ask", label: wordy }] }] as ChatOption[];
    const [menu] = chatOptionMenus(long);
    expect(menu.label).toBe("Claude Opus with the long…");
    expect(menu.items[0].label).toBe(wordy);
    const unbroken = [{ ...options[0], value: "ask", choices: [{ value: "ask", label: "x".repeat(300) }] }];
    expect(chatOptionMenus(unbroken as ChatOption[])[0].label).toBe(`${"x".repeat(28)}…`);
    const astral = [{ ...options[0], value: "ask", choices: [{ value: "ask", label: `${"x".repeat(27)}𝒳𝒳` }] }];
    expect(chatOptionMenus(astral as ChatOption[])[0].label).toBe(`${"x".repeat(27)}…`);
    // a value offered twice is one item
    const twice = [
      { ...options[0], choices: [...(options[0] as { choices: object[] }).choices, { value: "ask", label: "Again" }] },
    ];
    expect(chatOptionMenus(twice as ChatOption[])[0].items.map((item) => item.id)).toEqual(["ask", "code"]);
  });
});

/* ── the row and the buttons ── */

describe("chatAttention", () => {
  it("is not there while nobody is waited on", () => {
    expect(chatAttention(chatSummary(running()))).toBeNull();
    expect(chatAttention(chatSummary(createChatState()))).toBeNull();
    // a summary somebody made by hand: a count without a question to go to is no row
    expect(chatAttention({ ...chatSummary(ask(running(), "Allow?")), oldestQuestionId: null })).toBeNull();
    expect(chatAttention({ ...chatSummary(ask(running(), "Allow?")), questions: 0 })).toBeNull();
  });

  it("names the oldest question and carries the button that goes to it", () => {
    let state = ask(running(), `Allow ${BIDI}npm test?`);
    const id = lastId(state);
    const view = chatAttention(chatSummary(state))!;
    expect(view.key).toBe("attention");
    expect(text(one(view, attr("data-part", "label")))).toBe("Waiting on you: ");
    expect(text(one(view, attr("data-part", "title")))).toBe("Allow <U+202E>npm test?");
    const button = one(view, (node) => node.tag === "button");
    expect(button.attrs).toMatchObject({ type: "button", "data-jump-question": id });
    expect(text(button)).toBe("Show the question");
    // the question holds the primary action, not the way to it
    expect(classes(button)).not.toContain("bg-signal");
    expect(classes(button)).toContain("pointer-coarse:min-h-11");
    // the shape beside the words, not only the colour of the edge
    expect(all(view, (node) => node.tag === "svg" && node.attrs["aria-hidden"] === "true")).toHaveLength(1);
    expect(all(view, (node) => "aria-live" in node.attrs || "role" in node.attrs)).toEqual([]);
    expect(moving(view)).toEqual([]);

    state = ask(ask(state, "Second?"), "Third?");
    const more = chatAttention(chatSummary(state))!;
    expect(text(one(more, attr("data-part", "label")))).toBe("Waiting on you +2 more: ");
    // "+2 more" is one piece: in a narrow row it goes to the next line whole
    const count = one(more, attr("data-part", "value"));
    expect(text(count)).toBe("+2 more");
    expect(classes(count)).toEqual(expect.arrayContaining(["num", "whitespace-nowrap"]));
    expect(one(more, (node) => node.tag === "button").attrs["data-jump-question"]).toBe(id);
  });
});

describe("chatJump", () => {
  it("is not there while the reader is at the end", () => {
    expect(chatJump(chatSummary(running()), true)).toBeNull();
    expect(chatJump(chatSummary(ask(running(), "Allow?")), true)).toBeNull();
  });

  it("reads Latest and goes to the end when nobody is waited on", () => {
    const view = chatJump(chatSummary(running()), false)!;
    expect(view.tag).toBe("button");
    expect(view.attrs).toMatchObject({ type: "button", "data-jump-end": "" });
    expect(view.attrs).not.toHaveProperty("data-jump-question");
    expect(text(view)).toBe("Latest");
    expect(classes(view)).not.toContain("bg-signal");
    expect(classes(view)).toEqual(expect.arrayContaining(["h-9", "pointer-coarse:min-h-11"]));
  });

  it("reads Needs you and goes to the oldest question while one is open", () => {
    const state = ask(ask(running(), "First?"), "Second?");
    const first = state.items.find((item) => item.kind === "question")!.id;
    const view = chatJump(chatSummary(state), false)!;
    expect(view.attrs).toMatchObject({ type: "button", "data-jump-question": first });
    expect(view.attrs).not.toHaveProperty("data-jump-end");
    expect(text(view)).toBe("Needs you");
    expect(classes(view)).not.toContain("bg-signal");
    // one button under both words: a reader who has it focused keeps it
    expect(view.key).toBe(chatJump(chatSummary(running()), false)!.key);
    expect(moving(view)).toEqual([]);
  });

  it("reads Latest again once the reader has that question in front of them", () => {
    const state = ask(running(), "Allow?");
    const view = chatJump(chatSummary(state), false, true)!;
    expect(view.attrs).toMatchObject({ "data-jump-end": "" });
    expect(view.attrs).not.toHaveProperty("data-jump-question");
    expect(text(view)).toBe("Latest");
    expect(chatJump(chatSummary(state), true, true)).toBeNull();
  });
});

describe("CHAT", () => {
  it("is class strings for the parts of the frame", () => {
    expect(CHAT.root("h-96")).toContain("h-96");
    expect(CHAT.root()).toContain("[&>[data-part=body]]:flex");
    for (const name of ["header", "scroll", "thread", "jump", "attention", "footer"] as const)
      expect(CHAT[name], name).toEqual(expect.any(String));
    expect(CHAT.scroll).toContain("overflow-y-auto");
    // the Panel's title is the agent's to choose (a session title): one line, never wider than the panel
    const root = CHAT.root().split(" ");
    expect(root).toContain("[&>[data-part=header]>[data-part=title]]:truncate");
    expect(root).toContain("[&>[data-part=header]>[data-part=title]]:min-w-0");
    // a narrow panel with menus: they and the status get a line of their own, the status under the title's first letter
    const narrow = root.filter((name) => name.startsWith("@max-md:"));
    expect(narrow).toEqual([
      "@max-md:[&>[data-part=header]>[data-part=actions]:has(>[role=group])]:basis-full",
      "@max-md:[&>[data-part=header]>[data-part=actions]:has(>[role=group])>[data-chat-header]]:mr-auto",
    ]);
    // that a menu in the header opens over the transcript is the Panel's own doing (PANEL.header): nothing is added
    expect(root.filter((name) => /(^|:)z-/.test(name))).toEqual([]);
  });
});

/* ── a page ── */

type Renderer = "react" | "svelte";
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe("on a page", () => {
  let errorSpy: MockInstance, warnSpy: MockInstance;
  const cleanups: (() => void)[] = [];

  beforeEach(() => {
    vi.useFakeTimers();
    errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
  });
  afterEach(() => {
    while (cleanups.length) cleanups.pop()!();
    expect(errorSpy.mock.calls).toEqual([]);
    expect(warnSpy.mock.calls).toEqual([]);
    document.body.replaceChildren();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  /** Draws `view()` into the page through a renderer; `redraw` draws it again, from fresh VNodes. */
  function mount(renderer: Renderer, view: () => VNode) {
    const host = document.createElement("div");
    document.body.append(host);
    let redraw: () => void;
    if (renderer === "react") {
      const root: Root = createRoot(host);
      redraw = () => act(() => root.render(render(view())));
      cleanups.push(() => act(() => root.unmount()));
    } else {
      const props = reactive({ node: view() });
      const app = mountSvelte(View, { target: host, props });
      redraw = () => {
        props.node = view();
        flushSync();
      };
      cleanups.push(() => void unmount(app));
    }
    redraw();
    return { host, redraw };
  }

  /** A chat's frame as a shell lays it out: the scroller with the transcript, the jump button, the row, a composer. */
  function frame(renderer: Renderer, first: ChatState) {
    let state = first;
    let pinned = false;
    const view = () => {
      const summary = chatSummary(state);
      return h(
        "section",
        { "data-frame": "" },
        h(
          "div",
          { "data-scroller": "", tabindex: 0 },
          chatThread({ items: state.items, turn: state.turn, idPrefix: "c" }),
        ),
        h("div", { class: CHAT.jump }, chatJump(summary, pinned)),
        h("footer", {}, chatAttention(summary), h("textarea", { key: "composer", "aria-label": "Message" })),
      );
    };
    const { host, redraw } = mount(renderer, view);
    const root = host.querySelector<HTMLElement>("[data-frame]")!;
    const scroller = root.querySelector<HTMLElement>("[data-scroller]")!;
    // a view 100 px tall over a transcript of 1,000: jsdom lays nothing out, so the page says where things are
    Object.defineProperty(scroller, "clientHeight", { configurable: true, value: 100 });
    Object.defineProperty(scroller, "scrollHeight", { configurable: true, value: 1000 });
    const place = (el: Element, top: number, height: number) =>
      vi
        .spyOn(el, "getBoundingClientRect")
        .mockImplementation(
          () => ({ top: top - scroller.scrollTop, bottom: top + height - scroller.scrollTop }) as DOMRect,
        );
    return {
      root,
      scroller,
      place,
      composer: root.querySelector<HTMLElement>("textarea")!,
      card: (id: string) => questionCard(scroller, id)!,
      jump: () => root.querySelector<HTMLElement>("[data-chat-jump]"),
      show: () => root.querySelector<HTMLElement>("[data-chat-attention] button"),
      set(next: ChatState, nowPinned = pinned) {
        state = next;
        pinned = nowPinned;
        redraw();
      },
    };
  }

  describe("attachJump", () => {
    it.each<["show" | "jump", string]>([
      ["show", "the row above the composer"],
      ["jump", "the button over the transcript"],
    ])("takes the reader to the oldest question and puts focus on its first control (%s: %s)", (which) => {
      let state = ask(running(), "Allow the first?");
      const first = lastId(state);
      state = ask(say(state, "Some text."), "Allow the second?");
      const at = frame("react", state);
      cleanups.push(attachJump(at.root, { scroller: () => at.scroller }));
      at.place(at.card(first), 400, 60);
      at.place(at.card(lastId(state)), 700, 60);
      at.composer.focus();
      at[which]()!.click();
      // the least movement that shows the whole card: its end at the end of the view
      expect(at.scroller.scrollTop).toBe(360);
      expect(document.activeElement).toBe(questionControl(at.card(first)));
      expect(at.card(first).contains(document.activeElement)).toBe(true);
    });

    it("goes to the question that is still open when the one it was drawn for has been answered", () => {
      let state = ask(running(), "Allow the first?");
      const first = lastId(state);
      state = ask(state, "Allow the second?");
      const second = lastId(state);
      const at = frame("react", state);
      cleanups.push(attachJump(at.root, { scroller: () => at.scroller }));
      const stale = at.show()!.cloneNode(true) as HTMLElement;
      at.set(settleQuestion(state, first, "answered", { type: "option", optionId: "yes" }));
      at.root.querySelector("footer")!.append(stale);
      expect(stale.getAttribute("data-jump-question")).toBe(first);
      stale.click();
      expect(document.activeElement).toBe(questionControl(at.card(second)));
      stale.remove();
    });

    it("goes to the line a question left when no question is open any more", () => {
      const state = ask(running(), "Allow?");
      const id = lastId(state);
      const at = frame("react", state);
      cleanups.push(attachJump(at.root, { scroller: () => at.scroller }));
      const stale = at.show()!.cloneNode(true) as HTMLElement;
      at.set(settleQuestion(state, id, "withdrawn"));
      at.root.querySelector("footer")!.append(stale);
      stale.click();
      expect(document.activeElement).toBe(at.card(id).querySelector("[data-part=outcome]"));
      stale.remove();
    });

    it("focuses the first field of a form, where the reader starts to answer", () => {
      const state = openQuestion(running(), { title: "Name it", ask: { type: "form", fields: [nameField] } });
      const at = frame("react", state);
      cleanups.push(attachJump(at.root, { scroller: () => at.scroller }));
      at.show()!.click();
      expect(document.activeElement).toBe(at.card(lastId(state)).querySelector("input"));
    });

    it("goes to the end on Latest, and leaves focus on the scroller when the button had it", () => {
      const at = frame("react", say(running(), "Text."));
      cleanups.push(attachJump(at.root, { scroller: () => at.scroller }));
      expect(at.jump()!.textContent).toBe("Latest");
      at.jump()!.focus();
      at.jump()!.click();
      expect(at.scroller.scrollTop).toBe(1000);
      expect(document.activeElement).toBe(at.scroller);
    });

    it("leaves focus where it is on Latest when the button was pressed with a pointer", () => {
      const at = frame("react", say(running(), "Text."));
      cleanups.push(attachJump(at.root, { scroller: () => at.scroller }));
      at.composer.focus();
      at.jump()!.click();
      expect(at.scroller.scrollTop).toBe(1000);
      expect(document.activeElement).toBe(at.composer);
    });

    it("does nothing without a scroller, for a question that is not there, or for a press on anything else", () => {
      const state = ask(running(), "Allow?");
      const at = frame("react", state);
      let scroller: HTMLElement | null = null;
      cleanups.push(attachJump(at.root, { scroller: () => scroller }));
      at.composer.focus();
      expect(() => at.show()!.click()).not.toThrow();
      expect(document.activeElement).toBe(at.composer);
      scroller = at.scroller;
      const stray = document.createElement("button");
      stray.setAttribute("data-jump-question", 'no"such]id');
      at.root.append(stray);
      at.card(lastId(state)).remove();
      expect(() => stray.click()).not.toThrow();
      expect(document.activeElement).toBe(at.composer);
      at.composer.click();
      expect(at.scroller.scrollTop).toBe(0);
      stray.remove();
    });

    it("answers only what is inside its root", () => {
      const at = frame("react", say(running(), "Text."));
      cleanups.push(attachJump(at.root, { scroller: () => at.scroller }));
      // the page around the chat has a jump of its own, for something else
      document.body.setAttribute("data-jump-end", "");
      at.composer.click();
      at.scroller.click();
      document.body.removeAttribute("data-jump-end");
      expect(at.scroller.scrollTop).toBe(0);
      // its own button still works
      at.jump()!.click();
      expect(at.scroller.scrollTop).toBe(1000);
    });

    it("takes off the listener it put on, and nothing jumps afterwards", () => {
      const at = frame("react", ask(running(), "Allow?"));
      const added = vi.spyOn(at.root, "addEventListener");
      const removed = vi.spyOn(at.root, "removeEventListener");
      const off = attachJump(at.root, { scroller: () => at.scroller });
      expect(added.mock.calls.length).toBeGreaterThan(0);
      off();
      expect(removed.mock.calls.map(([type, fn]) => [type, fn])).toEqual(
        added.mock.calls.map(([type, fn]) => [type, fn]),
      );
      at.composer.focus();
      at.show()!.click();
      at.jump()!.click();
      expect(document.activeElement).toBe(at.composer);
      expect(at.scroller.scrollTop).toBe(0);
    });

    it.each<Renderer>(["react", "svelte"])(
      "keeps working when the frame is drawn again from fresh VNodes (%s)",
      (renderer) => {
        let state = say(running(), "Text.");
        const at = frame(renderer, state);
        cleanups.push(attachJump(at.root, { scroller: () => at.scroller }));
        for (let i = 0; i < 4; i++) {
          state = say(state, ` More ${i}.`);
          at.set(state);
        }
        const root = at.root;
        expect(document.querySelector("[data-frame]")).toBe(root);
        expect(root.querySelector("[data-scroller]")).toBe(at.scroller);
        // "Latest" becomes "Needs you" under the same button
        const button = at.jump()!;
        expect(button.textContent).toBe("Latest");
        button.focus();
        state = ask(state, "Allow?");
        at.set(state);
        expect(at.jump()).toBe(button);
        expect(button.textContent).toBe("Needs you");
        expect(document.activeElement).toBe(button);
        button.click();
        expect(document.activeElement).toBe(questionControl(at.card(lastId(state))));
        // answered: the row is gone, the button reads Latest again and goes to the end
        state = settleQuestion(state, lastId(state), "answered", { type: "option", optionId: "yes" });
        at.set(state);
        expect(at.show()).toBeNull();
        at.jump()!.click();
        expect(at.scroller.scrollTop).toBe(1000);
        // back at the end, the button goes
        at.set(state, true);
        expect(at.jump()).toBeNull();
      },
    );
  });

  describe("questionInView", () => {
    it("says whether the reader can answer from where they are", () => {
      const state = ask(say(running(), "Text."), "Allow?");
      const id = lastId(state);
      const at = frame("react", state);
      const control = questionControl(at.card(id))!;
      // jsdom lays nothing out: a control without a size is in front of nobody
      expect(questionInView(at.scroller, id)).toBe(false);
      at.place(at.scroller, 0, 100);
      at.place(control, 40, 36);
      expect(questionInView(at.scroller, id)).toBe(true);
      // the view is 100 px tall: 80 to 116 is cut off below, and scrolled past it is gone above
      at.place(control, 80, 36);
      expect(questionInView(at.scroller, id)).toBe(false);
      at.place(control, -20, 36);
      expect(questionInView(at.scroller, id)).toBe(false);
      at.place(control, 64, 36);
      expect(questionInView(at.scroller, id)).toBe(true);
      expect(questionInView(at.scroller, "nobody")).toBe(false);
      expect(questionInView(at.scroller, null)).toBe(false);
      expect(questionInView(null, id)).toBe(false);
    });
  });

  describe("chatHold", () => {
    it("holds the transcript still while the reader is inside a question, and only then", () => {
      let state = openQuestion(running(), { title: "Name it", ask: { type: "form", fields: [nameField] } });
      const form = lastId(state);
      state = ask(state, "Allow?");
      const options = lastId(state);
      const at = frame("react", state);
      expect(chatHold(at.scroller)).toBe(false);
      expect(chatHold(null)).toBe(false);
      at.card(form).querySelector("input")!.focus();
      expect(chatHold(at.scroller)).toBe(true);
      questionControl(at.card(options))!.focus();
      expect(chatHold(at.scroller)).toBe(true);
      at.composer.focus();
      expect(chatHold(at.scroller)).toBe(false);
      at.scroller.focus();
      expect(chatHold(at.scroller)).toBe(false);
      // the line a settled question leaves holds nothing back
      at.set(settleQuestion(state, options, "withdrawn"));
      at.card(options).querySelector<HTMLElement>("[data-part=outcome]")!.focus();
      expect(document.activeElement).toBe(at.card(options).querySelector("[data-part=outcome]"));
      expect(chatHold(at.scroller)).toBe(false);
    });
  });

  describe("followQuestion", () => {
    /** A frame whose scroller is followed, with the view 100 px tall at the end of a transcript of 1,000. */
    function followed(first: ChatState) {
      const at = frame("react", first);
      const pinned: boolean[] = [];
      cleanups.push(attachFollow(at.scroller, { onPinnedChange: (now) => pinned.push(now) }));
      // the scroller itself stays where it is on the page, whatever it has scrolled to
      vi.spyOn(at.scroller, "getBoundingClientRect").mockImplementation(() => ({ top: 0, bottom: 100 }) as DOMRect);
      expect(at.scroller.scrollTop).toBe(1000);
      return { ...at, pinned };
    }

    it("brings a question that opened into view, and stops following when that is not the end", () => {
      const before = say(running(), "Text.");
      const at = followed(before);
      const next = ask(before, "Allow?");
      at.set(next);
      // the card sits above the view: 700 to 760 of 1,000, the reader is at 900 to 1,000
      at.place(at.card(lastId(next)), 700, 60);
      at.scroller.scrollTop = 900;
      followQuestion(at.scroller, before, next, true);
      expect(at.scroller.scrollTop).toBe(700);
      expect(at.pinned).toEqual([false]);
    });

    it("moves nothing for a card that is already in view", () => {
      const before = say(running(), "Text.");
      const at = followed(before);
      const next = ask(before, "Allow?");
      at.set(next);
      at.scroller.scrollTop = 900;
      at.place(at.card(lastId(next)), 930, 60);
      followQuestion(at.scroller, before, next, true);
      expect(at.scroller.scrollTop).toBe(900);
      expect(at.pinned).toEqual([]);
    });

    it("shows the start of a card that is taller than the view", () => {
      const before = say(running(), "Text.");
      const at = followed(before);
      const next = ask(before, "Allow?");
      at.set(next);
      at.scroller.scrollTop = 600;
      at.place(at.card(lastId(next)), 650, 300);
      followQuestion(at.scroller, before, next, true);
      expect(at.scroller.scrollTop).toBe(650);
    });

    it("leaves a reader who scrolled away, or who is inside a question, where they are", () => {
      let before = openQuestion(running(), { title: "Name it", ask: { type: "form", fields: [nameField] } });
      const form = lastId(before);
      before = say(before, "Text.");
      const at = followed(before);
      const next = ask(before, "Allow?");
      at.set(next);
      // two wait now: the reader is taken to the oldest, the form
      at.place(at.card(form), 300, 60);
      at.place(at.card(lastId(next)), 700, 60);
      at.scroller.scrollTop = 900;
      // not at the end
      followQuestion(at.scroller, before, next, false);
      expect(at.scroller.scrollTop).toBe(900);
      // typing in another question's form
      at.card(form).querySelector("input")!.focus();
      followQuestion(at.scroller, before, next, true);
      expect(at.scroller.scrollTop).toBe(900);
      // back in the composer: now it is brought into view
      at.composer.focus();
      followQuestion(at.scroller, before, next, true);
      expect(at.scroller.scrollTop).toBe(300);
      // focus was never moved
      expect(document.activeElement).toBe(at.composer);
    });

    it("does nothing when no question opened, or there is no scroller", () => {
      const before = say(running(), "Text.");
      const at = followed(before);
      const next = say(before, " More.");
      at.set(next);
      at.scroller.scrollTop = 500;
      followQuestion(at.scroller, before, next, true);
      expect(at.scroller.scrollTop).toBe(500);
      expect(() => followQuestion(null, before, ask(before, "Allow?"), true)).not.toThrow();
      // a question the page does not show yet moves nothing either
      followQuestion(at.scroller, before, ask(before, "Allow?"), true);
      expect(at.scroller.scrollTop).toBe(500);
    });

    it("followChat takes a reader who sent a message to the end, wherever they were, and follows again", () => {
      const before = finish(say(running(), "Text."));
      const at = followed(before);
      // the reader went up to read
      at.scroller.scrollTop = 200;
      at.scroller.dispatchEvent(new Event("scroll"));
      expect(at.pinned).toEqual([false]);
      const next = startTurn(before, 2, [{ type: "text", text: "And now this" }]);
      at.set(next);
      followChat(at.scroller, before, next, false);
      expect(at.scroller.scrollTop).toBe(1000);
      expect(at.pinned).toEqual([false, true]);
      // nothing was sent: a reader who is away stays away
      at.scroller.scrollTop = 200;
      at.scroller.dispatchEvent(new Event("scroll"));
      const more = say(next, "Sure.", "m2");
      at.set(more);
      followChat(at.scroller, next, more, false);
      expect(at.scroller.scrollTop).toBe(200);
      expect(() => followChat(null, before, next, true)).not.toThrow();
    });

    it("followChat takes a reader who answered the last question to the end, and follows again", () => {
      const before = say(ask(say(running(), "Text."), "Allow?"), " More.", "m2");
      const id = chatSummary(before).oldestQuestionId!;
      const at = followed(before);
      // the reader went up to the question ("Show") and answers from there
      at.scroller.scrollTop = 200;
      at.scroller.dispatchEvent(new Event("scroll"));
      expect(at.pinned).toEqual([false]);
      const next = settleQuestion(before, id, "answered", { type: "option", optionId: "yes" });
      at.set(next);
      followChat(at.scroller, before, next, false);
      expect(at.scroller.scrollTop).toBe(1000);
      expect(at.pinned).toEqual([false, true]);
      // only that step: what the agent says next does not pull a reader who went up again
      at.scroller.scrollTop = 200;
      at.scroller.dispatchEvent(new Event("scroll"));
      const more = say(next, " Thanks.", "m3");
      at.set(more);
      followChat(at.scroller, next, more, false);
      expect(at.scroller.scrollTop).toBe(200);
    });

    it("followChat leaves a reader who answered one of two questions with the other one", () => {
      let before = ask(say(running(), "Text."), "Allow?");
      const first = lastId(before);
      before = ask(before, "And the tag?");
      const second = lastId(before);
      const at = followed(before);
      at.scroller.scrollTop = 200;
      at.scroller.dispatchEvent(new Event("scroll"));
      const next = settleQuestion(before, first, "answered", { type: "option", optionId: "yes" });
      at.set(next);
      followChat(at.scroller, before, next, false);
      expect(at.scroller.scrollTop).toBe(200);
      expect(at.pinned).toEqual([false]);
      // the second answer is the last: now the reader is taken to the end
      const last = settleQuestion(next, second, "declined", { type: "option", optionId: "no" });
      at.set(last);
      followChat(at.scroller, next, last, false);
      expect(at.scroller.scrollTop).toBe(1000);
    });

    it("followChat leaves a reader where they are when a question is taken from them", () => {
      const before = ask(say(running(), "Text."), "Allow?");
      const id = lastId(before);
      const at = followed(before);
      at.scroller.scrollTop = 200;
      at.scroller.dispatchEvent(new Event("scroll"));
      for (const outcome of ["withdrawn", "cancelled"] as const) {
        const next = settleQuestion(before, id, outcome);
        at.set(next);
        followChat(at.scroller, before, next, false);
        expect(at.scroller.scrollTop, outcome).toBe(200);
      }
    });

    it("followChat keeps a question that opened in front of a reader who is following", () => {
      const before = say(running(), "Text.");
      const at = followed(before);
      const next = ask(before, "Allow?");
      at.set(next);
      at.place(at.card(lastId(next)), 700, 60);
      at.scroller.scrollTop = 900;
      followChat(at.scroller, before, next, true);
      expect(at.scroller.scrollTop).toBe(700);
    });

    it("takes a chat that arrives with a question open to it", () => {
      const first = say(ask(say(running(), "Text."), "Allow?"), " More.", "m2");
      const at = followed(first);
      const id = chatSummary(first).oldestQuestionId!;
      at.place(at.card(id), 400, 60);
      followQuestion(at.scroller, null, first, true);
      expect(at.scroller.scrollTop).toBe(400);
    });
  });

  describe("attachAnnouncer", () => {
    const regions = (root: Element) => ({
      polite: root.querySelector<HTMLElement>("[data-chat-announcer=polite]")!,
      assertive: root.querySelector<HTMLElement>("[data-chat-announcer=assertive]")!,
    });
    const said = (el: Element) => [...el.children].map((child) => child.textContent);

    it("puts two hidden live regions in the page before there is anything to say", () => {
      const root = document.createElement("div");
      document.body.append(root);
      const announcer = attachAnnouncer(root);
      cleanups.push(announcer.cleanup);
      const { polite, assertive } = regions(root);
      expect(root.children).toHaveLength(2);
      expect(polite.getAttribute("aria-live")).toBe("polite");
      expect(assertive.getAttribute("aria-live")).toBe("assertive");
      for (const region of [polite, assertive]) {
        expect(region.className).toBe("sr-only");
        expect(region.getAttribute("aria-atomic")).toBe("false");
        expect(region.childNodes).toHaveLength(0);
        // not hidden from the reader it is for
        expect(region.hasAttribute("hidden")).toBe(false);
        expect(region.getAttribute("aria-hidden")).toBeNull();
      }
    });

    it("adds each message as an element of its own, in order, in the region of its level", () => {
      const root = document.createElement("div");
      document.body.append(root);
      const announcer = attachAnnouncer(root);
      cleanups.push(announcer.cleanup);
      const { polite, assertive } = regions(root);
      announcer.announce([
        { text: "Agent asks: Allow the first?", level: "assertive" },
        { text: "Tool failed: Run the tests", level: "polite" },
        { text: "Agent asks: Allow the second?", level: "assertive" },
      ]);
      expect(said(assertive)).toEqual(["Agent asks: Allow the first?", "Agent asks: Allow the second?"]);
      expect(said(polite)).toEqual(["Tool failed: Run the tests"]);
      // as text, whatever it holds
      announcer.announce([{ text: "<b>bold</b>", level: "polite" }]);
      expect(polite.querySelector("b")).toBeNull();
      expect(polite.lastElementChild!.textContent).toBe("<b>bold</b>");
    });

    it("says the same text twice: two elements, not one that did not change", () => {
      const root = document.createElement("div");
      document.body.append(root);
      const announcer = attachAnnouncer(root);
      cleanups.push(announcer.cleanup);
      const { polite } = regions(root);
      announcer.announce([{ text: "Agent finished.", level: "polite" }]);
      const first = polite.firstElementChild;
      announcer.announce([{ text: "Agent finished.", level: "polite" }]);
      expect(said(polite)).toEqual(["Agent finished.", "Agent finished."]);
      expect(polite.children[0]).toBe(first);
      expect(polite.children[1]).not.toBe(first);
      // and in one call
      announcer.announce([
        { text: "Agent finished.", level: "polite" },
        { text: "Agent finished.", level: "polite" },
      ]);
      expect(polite.children).toHaveLength(4);
    });

    it("takes each message out again after a while, each on its own clock", () => {
      const root = document.createElement("div");
      document.body.append(root);
      const announcer = attachAnnouncer(root);
      cleanups.push(announcer.cleanup);
      const { polite, assertive } = regions(root);
      announcer.announce([{ text: "one", level: "polite" }]);
      vi.advanceTimersByTime(ANNOUNCE_MS - 1000);
      announcer.announce([{ text: "two", level: "assertive" }]);
      expect(said(polite)).toEqual(["one"]);
      vi.advanceTimersByTime(1000);
      expect(said(polite)).toEqual([]);
      expect(said(assertive)).toEqual(["two"]);
      vi.advanceTimersByTime(ANNOUNCE_MS - 1000);
      expect(said(assertive)).toEqual([]);
      // the regions themselves stay
      expect(root.children).toHaveLength(2);
      expect(vi.getTimerCount()).toBe(0);
    });

    it("leaves nothing behind: no regions, no timers, and says nothing afterwards", () => {
      const root = document.createElement("div");
      document.body.append(root);
      const before = vi.getTimerCount();
      const announcer = attachAnnouncer(root);
      announcer.announce([
        { text: "one", level: "polite" },
        { text: "two", level: "assertive" },
      ]);
      expect(vi.getTimerCount()).toBe(before + 2);
      announcer.cleanup();
      expect(root.childNodes).toHaveLength(0);
      expect(vi.getTimerCount()).toBe(before);
      announcer.announce([{ text: "three", level: "polite" }]);
      expect(root.childNodes).toHaveLength(0);
      expect(vi.getTimerCount()).toBe(before);
      expect(() => announcer.cleanup()).not.toThrow();
    });

    it("skips what is not a message", () => {
      const root = document.createElement("div");
      document.body.append(root);
      const announcer = attachAnnouncer(root);
      cleanups.push(announcer.cleanup);
      const odd = [
        null,
        {},
        { text: "", level: "polite" },
        { text: "  ", level: "polite" },
        { text: 5, level: "polite" },
      ];
      expect(() => announcer.announce(odd as unknown as ChatAnnouncement[])).not.toThrow();
      expect(() => announcer.announce(undefined as unknown as ChatAnnouncement[])).not.toThrow();
      expect(root.querySelectorAll("[data-chat-announcer] > *")).toHaveLength(0);
      // a level nobody defined is said politely rather than lost
      announcer.announce([{ text: "kept", level: "loud" as never }]);
      expect(said(regions(root).polite)).toEqual(["kept"]);
    });

    it("two chats on a page each speak in their own regions", () => {
      const a = document.createElement("div");
      const b = document.createElement("div");
      document.body.append(a, b);
      const first = attachAnnouncer(a);
      const second = attachAnnouncer(b);
      cleanups.push(first.cleanup, second.cleanup);
      first.announce([{ text: "from the first", level: "polite" }]);
      expect(said(regions(a).polite)).toEqual(["from the first"]);
      expect(said(regions(b).polite)).toEqual([]);
      first.cleanup();
      expect(b.children).toHaveLength(2);
    });

    it.each<Renderer>(["react", "svelte"])(
      "keeps its regions when everything around them is drawn again from fresh VNodes (%s)",
      (renderer) => {
        let state = say(running(), "Text.");
        const view = () =>
          h(
            "section",
            { "data-frame": "" },
            chatThread({ items: state.items, turn: state.turn, idPrefix: "c" }),
            h("div", { key: "said", "data-said": "" }),
            h("footer", {}, chatAttention(chatSummary(state))),
          );
        const { host, redraw } = mount(renderer, view);
        const root = host.querySelector<HTMLElement>("[data-said]")!;
        const announcer = attachAnnouncer(root);
        cleanups.push(announcer.cleanup);
        const { polite, assertive } = regions(root);
        let prev = state;
        const step = (next: ChatState) => {
          state = next;
          announcer.announce(chatAnnouncements(prev, next));
          prev = next;
          redraw();
        };
        for (let i = 0; i < 5; i++) step(say(state, ` More ${i}.`));
        expect(said(polite)).toEqual([]);
        step(ask(state, "Allow npm test?"));
        step(ask(state, "Allow npm test?"));
        step(
          finish(
            settleQuestion(settleQuestion(state, lastId(state), "withdrawn"), state.items.at(-2)!.id, "withdrawn"),
          ),
        );
        // the same element, the same regions, everything said once and in order
        expect(host.querySelector("[data-said]")).toBe(root);
        expect(regions(root).polite).toBe(polite);
        expect(regions(root).assertive).toBe(assertive);
        expect(root.children).toHaveLength(2);
        expect(said(assertive)).toEqual(["Agent asks: Allow npm test?", "Agent asks: Allow npm test?"]);
        expect(said(polite)).toEqual([
          "Question withdrawn: Allow npm test?",
          "Question withdrawn: Allow npm test?",
          "Agent finished. Text.",
        ]);
        vi.advanceTimersByTime(ANNOUNCE_MS);
        expect(said(assertive)).toEqual([]);
        expect(said(polite)).toEqual([]);
      },
    );

    it("puts a region back that something took out of the page", () => {
      const root = document.createElement("div");
      document.body.append(root);
      const announcer = attachAnnouncer(root);
      cleanups.push(announcer.cleanup);
      const { polite } = regions(root);
      root.replaceChildren();
      announcer.announce([{ text: "still here", level: "polite" }]);
      expect(polite.parentNode).toBe(root);
      expect(said(polite)).toEqual(["still here"]);
    });
  });
});

/* ── what is said ── */

describe("chatAnnouncements", () => {
  const polite = (text: string): ChatAnnouncement => ({ text, level: "polite" });
  const assertive = (text: string): ChatAnnouncement => ({ text, level: "assertive" });
  const tool = (state: ChatState, id: string, status: "queued" | "running" | "done" | "failed", title = `Run ${id}`) =>
    upsertTool(state, { toolCallId: id, title, toolKind: "execute", status });

  // a session to step from
  const base = say(running(), "Looking at it.");
  const asked = ask(base, "Allow npm test?");
  const askedId = lastId(asked);
  const page = openQuestion(base, {
    title: "Sign in to Example",
    ask: { type: "url", url: "https://example.com/login", host: "example.com" },
  });
  const pageId = lastId(page);
  const awaiting = settleQuestion(page, pageId, "awaiting", { type: "accept" });
  const failedOnce = tool(base, "c1", "failed", "Run the tests");

  it.each<[string, ChatState | null | undefined, ChatState, ChatAnnouncement[]]>([
    ["the first state", null, asked, []],
    ["no state before", undefined, asked, []],
    ["the same state", asked, asked, []],
    ["a chunk of text", base, say(base, " More."), []],
    ["a new message", base, say(base, "Another.", "m2"), []],
    ["a thought", base, appendChunk(base, "thought", { type: "text", text: "Hm." }, { messageId: "th" }), []],
    ["the reader's prompt", createChatState(), running(), []],
    ["a tool starting", base, tool(base, "c1", "running"), []],
    ["a tool finishing", tool(base, "c1", "running"), tool(tool(base, "c1", "running"), "c1", "done"), []],
    ["a plan", base, setPlan(base, [{ title: "Read", status: "running" }]), []],
    ["usage", base, { ...base, usage: { used: 1, size: 2 } }, []],

    ["a question", base, asked, [assertive("Agent asks: Allow npm test?")]],
    [
      "two questions in one step",
      base,
      ask(asked, "Allow git push?"),
      [assertive("Agent asks: Allow npm test?"), assertive("Agent asks: Allow git push?")],
    ],
    [
      "two questions with the same words",
      base,
      ask(asked, "Allow npm test?"),
      [assertive("Agent asks: Allow npm test?"), assertive("Agent asks: Allow npm test?")],
    ],
    [
      "a question beside one that was open",
      asked,
      ask(asked, "Allow git push?"),
      [assertive("Agent asks: Allow git push?")],
    ],
    ["text while a question is open", asked, say(asked, " More."), []],
    ["a question without a title", base, ask(base, "  "), [assertive("Agent asks: Question")]],
    ["a question asked and withdrawn before the reader saw it", base, settleQuestion(asked, askedId, "withdrawn"), []],

    ["the reader's answer", asked, settleQuestion(asked, askedId, "answered", { type: "option", optionId: "yes" }), []],
    ["the reader declining", asked, settleQuestion(asked, askedId, "declined", { type: "decline" }), []],
    ["the reader dismissing", asked, settleQuestion(asked, askedId, "cancelled", { type: "cancel" }), []],
    [
      "a question withdrawn",
      asked,
      settleQuestion(asked, askedId, "withdrawn"),
      [polite("Question withdrawn: Allow npm test?")],
    ],
    [
      "a question cancelled under the reader",
      asked,
      settleQuestion(asked, askedId, "cancelled"),
      [polite("Question cancelled: Allow npm test?")],
    ],

    ["a page", base, page, [assertive("Agent asks: Sign in to Example")]],
    ["a page being opened", page, awaiting, []],
    [
      "a page that reported back",
      awaiting,
      settleQuestion(awaiting, pageId, "answered"),
      [polite("Page finished: Sign in to Example")],
    ],
    ["a page the reader gave up on", awaiting, settleQuestion(awaiting, pageId, "cancelled", { type: "cancel" }), []],
    [
      "a page cancelled under the reader",
      awaiting,
      settleQuestion(awaiting, pageId, "cancelled"),
      [polite("Question cancelled: Sign in to Example")],
    ],

    [
      "a tool that failed",
      tool(base, "c1", "running", "Run the tests"),
      failedOnce,
      [polite("Tool failed: Run the tests")],
    ],
    ["a tool that arrives failed", base, failedOnce, [polite("Tool failed: Run the tests")]],
    ["a failed tool reporting again", failedOnce, tool(failedOnce, "c1", "failed", "Run the tests again"), []],
    [
      "three tools failing at once",
      base,
      tool(tool(failedOnce, "c2", "failed"), "c3", "failed"),
      [polite("3 tools failed")],
    ],

    ["a notice", base, addNotice(base, { status: "idle", title: "Reconnected" }), [polite("Reconnected")]],
    [
      "a notice with more to say",
      base,
      addNotice(base, { status: "blocked", title: "Rate limited", detail: "Trying again in 20 s" }),
      [polite("Rate limited. Trying again in 20 s")],
    ],
    [
      "a failure",
      base,
      addNotice(base, { status: "failed", title: "Connection lost" }),
      [assertive("Connection lost")],
    ],

    ["a turn that finished", base, finish(base), [polite("Agent finished. Looking at it.")]],
    ["a turn that finished without a word", running(), finish(running()), [polite("Agent finished.")]],
    [
      "a turn that finished, several steps later",
      base,
      finish(say(say(base, " I ran the tests! They pass."), "All good.", "m2")),
      [polite("Agent finished. All good.")],
    ],
    [
      "a turn that failed",
      base,
      endTurn(base, 1, { kind: "error", message: "Connection reset" }),
      [assertive("Connection reset")],
    ],
    [
      "a turn that ran out of room",
      base,
      endTurn(base, 1, { kind: "stop", reason: "max_tokens" }),
      [polite("Stopped: output limit reached")],
    ],
    ["a turn the reader stopped", base, endTurn(base, 1, { kind: "stop", reason: "cancelled" }), [polite("Stopped")]],
    [
      "a turn stopped with a question open",
      asked,
      endTurn(settleQuestion(asked, askedId, "cancelled"), 1, { kind: "stop", reason: "cancelled" }),
      [polite("Question cancelled: Allow npm test?"), polite("Stopped")],
    ],
    [
      "a turn that refused",
      base,
      endTurn(base, 1, { kind: "stop", reason: "refusal" }),
      [assertive("The agent declined this request")],
    ],
    [
      "one of two turns ending",
      startTurn(base, 2, [{ type: "text", text: "And this" }]),
      finish(startTurn(base, 2, [{ type: "text", text: "And this" }]), 1),
      [],
    ],
    ["a turn starting", finish(base), startTurn(finish(base), 2, [{ type: "text", text: "Next" }]), []],

    ["history being replayed", { ...base, loading: true }, { ...asked, loading: true }, []],
    ["the end of a replay", { ...base, loading: true }, finish(tool(base, "c1", "failed")), []],
    [
      "the end of a replay that left a question open",
      { ...asked, loading: true },
      say(asked, " More."),
      [assertive("Agent asks: Allow npm test?")],
    ],
    ["the start of a replay", base, { ...asked, loading: true }, []],
    ["a chat that was reset", asked, createChatState(), []],
    // another transcript in place of the last one: nothing in it just happened, but what is open in it waits now
    [
      "another session altogether",
      asked,
      ask(createChatState(), "Allow something else?"),
      [assertive("Agent asks: Allow something else?")],
    ],
    // generated ids start over after a reset, so the new transcript can hold ids the old one had
    [
      "a new chat whose ids start over",
      asked,
      ask(running(), "Allow something else?"),
      [assertive("Agent asks: Allow something else?")],
    ],
    [
      "another session with more in it",
      base,
      { ...asked, items: asked.items.map((item) => ({ ...item, id: `x-${item.id}` })) },
      [assertive("Agent asks: Allow npm test?")],
    ],
    ["another session with nothing open", asked, finish(tool(say(running(), "Other."), "c9", "failed")), []],
    // it opens with the same words, so item by item it could be this one grown: its count gives it away
    [
      "another session that began the same way, counted from further back",
      { ...running(), seq: 40 },
      addNotice(running(), { status: "failed", title: "Connection lost" }),
      [],
    ],
  ])("%s", (_name, prev, next, expected) => {
    expect(chatAnnouncements(prev, next)).toEqual(expected);
  });

  it("says nothing for any of a hundred chunks, in text, thought or tool output", () => {
    let state = running();
    const spoken: ChatAnnouncement[] = [];
    for (let i = 0; i < 100; i++) {
      const prev = state;
      if (i % 3 === 0) state = say(state, `word ${i} `);
      else if (i % 3 === 1)
        state = appendChunk(state, "thought", { type: "text", text: `hm ${i} ` }, { messageId: "th" });
      else
        state = upsertTool(state, {
          toolCallId: "c1",
          title: "Run",
          toolKind: "execute",
          status: "running",
          output: `line ${i}`,
        });
      spoken.push(...chatAnnouncements(prev, state));
    }
    expect(spoken).toEqual([]);
  });

  it("says every question once and every finished turn once over a whole session, step by step", () => {
    const steps: ChatState[] = [createChatState()];
    const push = (next: ChatState) => void steps.push(next);
    const now = () => steps[steps.length - 1];
    for (let turn = 1; turn <= 3; turn++) {
      push(startTurn(now(), turn, [{ type: "text", text: `Do ${turn}` }]));
      push(say(now(), `Working on ${turn}.`, `m${turn}`));
      push(upsertTool(now(), { toolCallId: `c${turn}`, title: `Run ${turn}`, toolKind: "execute", status: "running" }));
      push(ask(now(), `Allow step ${turn}?`));
      push(say(now(), " Still here."));
      push(settleQuestion(now(), lastId(steps[steps.length - 2]), "answered", { type: "option", optionId: "yes" }));
      push(upsertTool(now(), { toolCallId: `c${turn}`, status: "done" }));
      push(say(now(), ` Finished ${turn}.`, `m${turn}`));
      push(finish(now(), turn));
    }
    const spoken = steps.slice(1).flatMap((next, i) => chatAnnouncements(steps[i], next));
    expect(spoken).toEqual([
      assertive("Agent asks: Allow step 1?"),
      polite("Agent finished. Finished 1."),
      assertive("Agent asks: Allow step 2?"),
      polite("Agent finished. Finished 2."),
      assertive("Agent asks: Allow step 3?"),
      polite("Agent finished. Finished 3."),
    ]);
    // read in larger steps (a shell draws once a frame), a question still open is still said once
    const coarse = [steps[0], steps[2], steps[5], steps[9], steps[13], steps[steps.length - 1]];
    const heard = coarse.slice(1).flatMap((next, i) => chatAnnouncements(coarse[i], next));
    expect(heard.filter((message) => message.text === "Agent asks: Allow step 1?")).toHaveLength(1);
    expect(heard.filter((message) => message.text.startsWith("Agent finished."))).toHaveLength(2);
  });

  it("says a turn that began and finished between two readings of the state", () => {
    // a shell reads the state once a frame: a quick turn is over before it looks again
    const idle = finish(base);
    let quick = startTurn(idle, 2, [{ type: "text", text: "And the version?" }]);
    quick = say(quick, "It is 1.2. Nothing else changed.", "m9");
    expect(chatAnnouncements(idle, finish(quick, 2))).toEqual([polite("Agent finished. It is 1.2.")]);
    // from the very first state, too
    const first = finish(say(running(), "Hello.", "m1"));
    expect(chatAnnouncements(createChatState(), first)).toEqual([polite("Agent finished. Hello.")]);
    // one that left a notice says the notice only
    const stopped = endTurn(quick, 2, { kind: "stop", reason: "max_tokens" });
    expect(chatAnnouncements(idle, stopped)).toEqual([polite("Stopped: output limit reached")]);
    // while it still runs, nothing; and a reader's message that only arrived in a replay is not a turn
    expect(chatAnnouncements(idle, quick)).toEqual([]);
    const replayed = appendChunk(idle, "user", { type: "text", text: "From history" });
    expect(chatAnnouncements(idle, replayed)).toEqual([]);
  });

  it("says nothing of another session's past when it takes the place of this one, though their ids are alike", async () => {
    // two real sessions: each counts its ids from one
    const sessionOf = async (prompts: string[], end: string) => {
      const chat = createAcpChat();
      chat.start({ sessionId: "s" });
      for (const [n, prompt] of prompts.entries()) {
        const turn = chat.prompt(prompt, () => {
          chat.sessionUpdate({
            sessionId: "s",
            update: { sessionUpdate: "tool_call", toolCallId: `c${n}`, title: `Run ${n}`, status: "failed" },
          });
          chat.sessionUpdate({
            sessionId: "s",
            update: { sessionUpdate: "agent_message_chunk", content: { type: "text", text: `Reply ${n}.` } },
          });
          return Promise.resolve({ stopReason: end });
        });
        await turn;
      }
      return chat;
    };
    const short = await sessionOf(["One"], "end_turn");
    const long = await sessionOf(["Two", "Three", "Four"], "max_tokens");
    const shared = long.get().items.filter((item) => short.get().items.some((other) => other.id === item.id));
    expect(shared.length).toBeGreaterThan(0);
    expect(long.get().items.filter((item) => item.kind === "notice")).toHaveLength(3);
    // the other store handed to the same chat
    expect(chatAnnouncements(short.get(), long.get())).toEqual([]);
    expect(chatAnnouncements(long.get(), short.get())).toEqual([]);
    // a stored session put into the same store
    const before = short.get();
    short.reset(JSON.parse(JSON.stringify(long.get())) as ChatState);
    expect(short.get().seq).toBeGreaterThanOrEqual(before.seq);
    expect(chatAnnouncements(before, short.get())).toEqual([]);
    // and what happens in it from then on is said as ever
    const then = short.get();
    short.update((state) => addNotice(state, { status: "idle", title: "Reconnected" }));
    expect(chatAnnouncements(then, short.get())).toEqual([polite("Reconnected")]);
  });

  it("says nothing when the same transcript comes back as new objects", () => {
    // a session stored and loaded again: every item is another object, none of them is news
    let state = tool(asked, "c1", "failed");
    state = settleQuestion(state, askedId, "withdrawn");
    state = ask(state, "Allow the rest?");
    state = addNotice(state, { status: "failed", title: "Connection lost", detail: "Timed out" });
    const again = JSON.parse(JSON.stringify(state)) as ChatState;
    expect(again.items).not.toBe(state.items);
    expect(chatAnnouncements(state, again)).toEqual([]);
    const ended = endTurn(state, 1, { kind: "stop", reason: "max_tokens" });
    expect(chatAnnouncements(ended, JSON.parse(JSON.stringify(ended)) as ChatState)).toEqual([]);
  });

  it("cuts a title nobody could listen to the end of", () => {
    const wordy = `Run ${"a very long command ".repeat(40)}`;
    const said = (state: ChatState) => chatAnnouncements(base, state)[0].text;
    for (const [state, lead] of [
      [ask(base, wordy), "Agent asks: "],
      [tool(base, "c1", "failed", wordy), "Tool failed: "],
      [addNotice(base, { status: "idle", title: wordy }), ""],
    ] as const) {
      const text = said(state);
      expect(text.startsWith(`${lead}Run a very long command`)).toBe(true);
      expect(text.length).toBeLessThanOrEqual(lead.length + 161);
      expect(text.endsWith("…")).toBe(true);
    }
    const detailed = said(addNotice(base, { status: "failed", title: "Failed", detail: "x".repeat(5000) }));
    expect(detailed).toBe(`Failed. ${"x".repeat(160)}…`);
    // the summary keeps the whole title: the row that shows it cuts it to its width
    expect(chatSummary(ask(base, wordy)).oldestQuestionTitle).toBe(wordy.trim());
  });

  it("says the first sentence of the reply as plain words of a length that can be listened to", () => {
    const reply = (words: string) => chatAnnouncements(base, finish(say(base, words, "m2")))[0].text;
    expect(reply("The tests **pass** now. I also fixed a typo.")).toBe("Agent finished. The tests pass now.");
    expect(reply("# Summary\n\nAll done.")).toBe("Agent finished. Summary");
    expect(reply("See [the report](https://example.com/r) for more.")).toBe("Agent finished. See the report for more.");
    expect(reply("- first thing\n- second thing")).toBe("Agent finished. first thing");
    expect(reply("Version 1.2 is out! More soon.")).toBe("Agent finished. Version 1.2 is out!");
    expect(reply("```sh\nnpm test\n```")).toBe("Agent finished.");
    expect(reply("<img src=x onerror=alert(1)> done.")).toBe("Agent finished. <img src=x onerror=alert(1)> done.");
    const long = reply(`${"very ".repeat(80)}long`);
    expect(long.length).toBeLessThanOrEqual("Agent finished. ".length + 161);
    expect(long.endsWith("…")).toBe(true);
    expect(long).not.toMatch(/\s…$/);
    const unbroken = reply("x".repeat(500));
    expect(unbroken.length).toBeLessThanOrEqual("Agent finished. ".length + 161);
  });

  it("does not take words from inside a tool, from a reply that was dropped, or from before the reader's prompt", () => {
    let state = tool(base, "c1", "done");
    const toolId = lastId(state);
    state = appendChunk(state, "agent", { type: "text", text: "Inner words." }, { messageId: "in", parentId: toolId });
    expect(chatAnnouncements(base, finish(state))).toEqual([polite("Agent finished. Looking at it.")]);
    // a turn with no reply of its own does not repeat the last turn's
    const second = startTurn(finish(base), 2, [{ type: "text", text: "Again" }]);
    expect(chatAnnouncements(second, finish(second, 2))).toEqual([polite("Agent finished.")]);
  });

  it("writes out marks that would reorder the words, wherever they come from", () => {
    const title = `Allow ${BIDI}gnp.exe?`;
    expect(chatAnnouncements(base, ask(base, title))).toEqual([assertive("Agent asks: Allow <U+202E>gnp.exe?")]);
    const open = ask(base, title);
    expect(chatAnnouncements(open, settleQuestion(open, lastId(open), "withdrawn"))).toEqual([
      polite("Question withdrawn: Allow <U+202E>gnp.exe?"),
    ]);
    expect(chatAnnouncements(open, settleQuestion(open, lastId(open), "cancelled"))).toEqual([
      polite("Question cancelled: Allow <U+202E>gnp.exe?"),
    ]);
    expect(chatAnnouncements(base, tool(base, "c1", "failed", `Run ${BIDI}x`))).toEqual([
      polite("Tool failed: Run <U+202E>x"),
    ]);
    expect(
      chatAnnouncements(base, addNotice(base, { status: "idle", title: `No${BIDI}te`, detail: `de${BIDI}tail\nmore` })),
    ).toEqual([polite("No<U+202E>te. de<U+202E>tail more")]);
    expect(chatAnnouncements(base, finish(say(base, `Do${BIDI}ne.`, "m2")))).toEqual([
      polite("Agent finished. Do<U+202E>ne."),
    ]);
    const everything = [
      ...chatAnnouncements(base, ask(base, title)),
      ...chatAnnouncements(base, finish(say(base, `Do${BIDI}ne.`, "m2"))),
    ];
    expect(JSON.stringify(everything)).not.toContain(BIDI);
  });

  it("lives with states that hold anything", () => {
    const odd = {
      ...base,
      items: [null, 5, { kind: "question", id: "q" }, { kind: "tool", id: "t", status: "failed" }],
    };
    expect(() => chatAnnouncements(base, odd as unknown as ChatState)).not.toThrow();
    expect(() => chatAnnouncements(odd as unknown as ChatState, base)).not.toThrow();
    expect(chatAnnouncements({ ...base, items: undefined } as unknown as ChatState, base)).toEqual([]);
  });
});

describe("chatOpened", () => {
  const base = say(running(), "Text.");

  it("is the oldest open question when one opened in the step", () => {
    const one = ask(base, "Allow the first?");
    expect(chatOpened(base, one)).toBe(lastId(one));
    // a second one opens while the first waits: the reader is still sent to the oldest
    const two = ask(one, "Allow the second?");
    expect(chatOpened(one, two)).toBe(lastId(one));
    expect(chatOpened(one, two)).toBe(chatSummary(two).oldestQuestionId);
  });

  it("is null when nothing opened", () => {
    const one = ask(base, "Allow?");
    expect(chatOpened(one, one)).toBeNull();
    expect(chatOpened(base, say(base, " More."))).toBeNull();
    // text arrives while a question waits
    expect(chatOpened(one, say(one, "More.", "m2"))).toBeNull();
    // a question was answered and another still waits
    const two = ask(one, "And this?");
    expect(chatOpened(two, settleQuestion(two, lastId(one), "answered"))).toBeNull();
    // the last one was answered
    expect(chatOpened(one, settleQuestion(one, lastId(one), "answered"))).toBeNull();
    // a change that is not in the transcript
    expect(chatOpened(one, { ...one, title: "Renamed" })).toBeNull();
  });

  it("takes a chat that starts, or comes out of history, with a question open as one that opened", () => {
    const one = ask(base, "Allow?");
    expect(chatOpened(null, one)).toBe(lastId(one));
    expect(chatOpened(undefined, one)).toBe(lastId(one));
    expect(chatOpened(null, base)).toBeNull();
    // while history is replayed nothing is brought into view; when it ends, what waits is
    const replay = { ...one, loading: true };
    expect(chatOpened(base, replay)).toBeNull();
    expect(chatOpened(null, replay)).toBeNull();
    expect(chatOpened(replay, one)).toBe(lastId(one));
  });

  it("does not trust ids across transcripts", () => {
    const one = ask(base, "Allow?");
    // another session whose question happens to have the same id
    const other = ask(say(startTurn(createChatState(), 1, [{ type: "text", text: "Else" }]), "Other."), "Delete?");
    expect(lastId(other)).toBe(lastId(one));
    expect(chatOpened(one, other)).toBe(lastId(other));
  });

  it("lives with states that hold anything", () => {
    const odd = { ...base, items: [null, 5, { kind: "question", id: "q" }] } as unknown as ChatState;
    expect(() => chatOpened(base, odd)).not.toThrow();
    expect(() => chatOpened(odd, ask(base, "Allow?"))).not.toThrow();
    expect(chatOpened(base, { ...base, items: undefined } as unknown as ChatState)).toBeNull();
    expect(() => chatOpened({ ...base, items: undefined } as unknown as ChatState, ask(base, "Allow?"))).not.toThrow();
  });
});

describe("chatSent", () => {
  const base = say(running(), "Text.");
  const done = finish(base);
  const again = (state: ChatState, turn = 2) => startTurn(state, turn, [{ type: "text", text: "And now this" }]);

  it("is true for the step in which the reader's message arrived", () => {
    expect(chatSent(done, again(done))).toBe(true);
    expect(chatSent(createChatState(), running())).toBe(true);
    // the agent answered before the page was drawn again: it is still the step the message came in
    expect(chatSent(done, say(again(done), "Sure.", "m2"))).toBe(true);
    // a turn that began and ended inside one step
    expect(chatSent(done, endTurn(say(again(done), "Sure.", "m2"), 2, { kind: "stop", reason: "end_turn" }))).toBe(
      true,
    );
  });

  it("is false for every other step", () => {
    const sent = again(done);
    expect(chatSent(sent, sent)).toBe(false);
    expect(chatSent(sent, say(sent, "Sure.", "m2"))).toBe(false);
    expect(chatSent(base, ask(base, "Allow?"))).toBe(false);
    expect(chatSent(base, done)).toBe(false);
    expect(chatSent(sent, { ...sent, title: "Renamed" })).toBe(false);
    // a turn with nothing in it (the app started one for the agent) is not a message
    expect(chatSent(done, startTurn(done, 2, []))).toBe(false);
    // what the agent echoes of the reader's words is not a new message of theirs
    expect(chatSent(sent, appendChunk(sent, "user", { type: "text", text: "And now this" }))).toBe(false);
  });

  it("is false on the first state, while history is replayed, and for another transcript", () => {
    const sent = again(done);
    expect(chatSent(null, sent)).toBe(false);
    expect(chatSent(undefined, sent)).toBe(false);
    expect(chatSent(done, { ...sent, loading: true })).toBe(false);
    expect(chatSent({ ...done, loading: true }, sent)).toBe(false);
    const other = startTurn(createChatState(), 1, [{ type: "text", text: "Another session" }]);
    expect(chatSent(done, other)).toBe(false);
    // another session that is further on: its last prompt is new to this one, and still nothing was sent here
    const further = again(finish(say(other, "Reply.")));
    expect(further.items.length).toBeGreaterThan(done.items.length);
    expect(done.items.some((item) => item.id === further.items[further.items.length - 1].id)).toBe(false);
    expect(chatSent(done, further)).toBe(false);
  });

  it("lives with states that hold anything", () => {
    const odd = { ...base, items: [null, 5, { kind: "message", id: "x" }] } as unknown as ChatState;
    expect(() => chatSent(base, odd)).not.toThrow();
    expect(() => chatSent(odd, again(done))).not.toThrow();
    expect(chatSent(base, { ...base, items: undefined } as unknown as ChatState)).toBe(false);
  });
});

describe("chatAnswered", () => {
  const base = say(running(), "Text.");
  const one = ask(base, "Allow?");
  const id = lastId(one);
  const yes = { type: "option", optionId: "yes" } as const;

  it("is true for the step in which the reader answered the last question that waited", () => {
    expect(chatAnswered(one, settleQuestion(one, id, "answered", yes))).toBe(true);
    expect(chatAnswered(one, settleQuestion(one, id, "declined", { type: "option", optionId: "no" }))).toBe(true);
    // their own Dismiss is an answer of theirs too
    expect(chatAnswered(one, settleQuestion(one, id, "cancelled", { type: "cancel" }))).toBe(true);
    // a form, and a page they agreed to open (it waits for the page now, not for them)
    const form = openQuestion(base, { title: "Name it", ask: { type: "form", fields: [nameField] } });
    const sent = settleQuestion(form, lastId(form), "answered", { type: "form", values: { name: "main" } });
    expect(chatAnswered(form, sent)).toBe(true);
    const page = openQuestion(base, {
      title: "Sign in",
      ask: { type: "url", url: "https://example.com/", host: "example.com" },
    });
    expect(chatAnswered(page, settleQuestion(page, lastId(page), "awaiting", { type: "accept" }))).toBe(true);
    // the agent went on before the page was drawn again: it is still the step the answer was given in
    expect(chatAnswered(one, say(settleQuestion(one, id, "answered", yes), "Thanks.", "m2"))).toBe(true);
    expect(chatAnswered(one, finish(settleQuestion(one, id, "answered", yes)))).toBe(true);
  });

  it("is false while another question still waits, and true once that one is answered", () => {
    const two = ask(one, "And the tag?");
    const first = settleQuestion(two, id, "answered", yes);
    expect(chatAnswered(two, first)).toBe(false);
    expect(chatAnswered(first, settleQuestion(first, lastId(two), "answered", yes))).toBe(true);
    // both in one step
    expect(chatAnswered(two, settleQuestion(first, lastId(two), "answered", yes))).toBe(true);
    // answered, and the agent asked again at once: the new question is where the reader is wanted
    expect(chatAnswered(one, ask(settleQuestion(one, id, "answered", yes), "And the tag?"))).toBe(false);
  });

  it("is false for a question that was taken from the reader", () => {
    expect(chatAnswered(one, settleQuestion(one, id, "withdrawn"))).toBe(false);
    // Stop, or the turn ending under it
    expect(chatAnswered(one, settleQuestion(one, id, "cancelled"))).toBe(false);
    // an answer the reader gave to an earlier question is not an answer to this one
    const later = ask(settleQuestion(one, id, "answered", yes), "And the tag?");
    expect(chatAnswered(later, settleQuestion(later, lastId(later), "withdrawn"))).toBe(false);
    const chat = createAcpChat();
    chat.startTurn([{ type: "text", text: "Go" }]);
    void chat.ask({ title: "Allow?", ask: { type: "options", options: allow } });
    const open = chat.get();
    chat.stop();
    expect(chatSummary(chat.get()).questions).toBe(0);
    expect(chatAnswered(open, chat.get())).toBe(false);
  });

  it("is true for an answer given through a store", () => {
    const chat = createAcpChat();
    chat.startTurn([{ type: "text", text: "Go" }]);
    const asked = chat.ask({ title: "Allow?", ask: { type: "options", options: allow } });
    const open = chat.get();
    expect(chat.answer(asked.id, yes)).toBe(true);
    expect(chatAnswered(open, chat.get())).toBe(true);
  });

  it("is false for every other step", () => {
    const answered = settleQuestion(one, id, "answered", yes);
    expect(chatAnswered(one, one)).toBe(false);
    expect(chatAnswered(base, one)).toBe(false);
    expect(chatAnswered(base, say(base, " More."))).toBe(false);
    expect(chatAnswered(one, say(one, "More.", "m2"))).toBe(false);
    expect(chatAnswered(one, { ...one, title: "Renamed" })).toBe(false);
    // the step after the answer: nothing was answered in it
    expect(chatAnswered(answered, say(answered, "Thanks.", "m2"))).toBe(false);
    // a page that reports back was answered when the reader agreed to open it
    const page = openQuestion(base, {
      title: "Sign in",
      ask: { type: "url", url: "https://example.com/", host: "example.com" },
    });
    const opened = settleQuestion(page, lastId(page), "awaiting", { type: "accept" });
    expect(chatAnswered(opened, settleQuestion(opened, lastId(page), "answered"))).toBe(false);
  });

  it("is false on the first state, while history is replayed, and for another transcript", () => {
    const answered = settleQuestion(one, id, "answered", yes);
    expect(chatAnswered(null, answered)).toBe(false);
    expect(chatAnswered(undefined, answered)).toBe(false);
    expect(chatAnswered(one, { ...answered, loading: true })).toBe(false);
    expect(chatAnswered({ ...one, loading: true }, answered)).toBe(false);
    // another session, whose question under the same id was answered long ago
    const other = ask(
      say(startTurn(createChatState(), 1, [{ type: "text", text: "Another session" }]), "Other."),
      "Delete it?",
    );
    expect(lastId(other)).toBe(id);
    expect(chatAnswered(one, settleQuestion(other, id, "answered", yes))).toBe(false);
  });

  it("lives with states that hold anything", () => {
    const odd = { ...base, items: [null, 5, { kind: "question", id }] } as unknown as ChatState;
    expect(() => chatAnswered(one, odd)).not.toThrow();
    expect(() => chatAnswered(odd, one)).not.toThrow();
    expect(chatAnswered(one, { ...one, items: undefined } as unknown as ChatState)).toBe(false);
    expect(chatAnswered({ ...one, items: undefined } as unknown as ChatState, one)).toBe(false);
  });
});

describe("chatFrames", () => {
  /** A store of numbers, and what is listening to it. */
  function counter(start = 0) {
    let value = start;
    const listeners = new Set<(n: number) => void>();
    const store: ChatSource<number> = {
      get: () => value,
      subscribe(listener) {
        listeners.add(listener);
        return () => void listeners.delete(listener);
      },
    };
    return {
      store,
      listeners,
      set(next: number) {
        value = next;
        for (const listener of [...listeners]) listener(next);
      },
    };
  }
  const frame = () => vi.advanceTimersByTime(16);
  let hidden = false;

  beforeEach(() => {
    vi.useFakeTimers();
    hidden = false;
    vi.spyOn(document, "hidden", "get").mockImplementation(() => hidden);
  });
  afterEach(() => {
    expect(vi.getTimerCount(), "nothing left waiting").toBe(0);
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it("tells its listeners once per frame, however often the store changes, and ends on the last state", () => {
    const { store, set } = counter();
    const frames = chatFrames(store);
    const told: number[] = [];
    const off = frames.subscribe((n) => told.push(n));
    expect(frames.get()).toBe(0);
    for (let i = 1; i <= 50; i++) set(i);
    // not shown yet: what a view reads is what it was last told
    expect(told).toEqual([]);
    expect(frames.get()).toBe(0);
    expect(vi.getTimerCount()).toBe(1);
    frame();
    expect(told).toEqual([50]);
    expect(frames.get()).toBe(50);
    for (let i = 51; i <= 60; i++) set(i);
    frame();
    expect(told).toEqual([50, 60]);
    // a quiet store asks for no frames
    expect(vi.getTimerCount()).toBe(0);
    frame();
    expect(told).toEqual([50, 60]);
    off();
  });

  it("says nothing when the store came back to what is shown", () => {
    const { store, set } = counter(3);
    const frames = chatFrames(store);
    const tell = vi.fn();
    const off = frames.subscribe(tell);
    set(4);
    set(3);
    frame();
    expect(tell).not.toHaveBeenCalled();
    off();
  });

  it("uses a timer while the page is hidden, where no frame comes", () => {
    const raf = vi.spyOn(globalThis, "requestAnimationFrame");
    const { store, set } = counter();
    const frames = chatFrames(store);
    const told: number[] = [];
    const off = frames.subscribe((n) => told.push(n));
    hidden = true;
    set(1);
    set(2);
    expect(raf).not.toHaveBeenCalled();
    vi.advanceTimersByTime(HIDDEN_FRAME_MS - 1);
    expect(told).toEqual([]);
    vi.advanceTimersByTime(1);
    expect(told).toEqual([2]);
    // visible again: frames again
    hidden = false;
    set(3);
    expect(raf).toHaveBeenCalledTimes(1);
    frame();
    expect(told).toEqual([2, 3]);
    off();
  });

  it("moves a frame that was waiting to the timer when the page goes out of sight", () => {
    const cancel = vi.spyOn(globalThis, "cancelAnimationFrame");
    const { store, set } = counter();
    const frames = chatFrames(store);
    const told: number[] = [];
    const off = frames.subscribe((n) => told.push(n));
    set(1);
    hidden = true;
    document.dispatchEvent(new Event("visibilitychange"));
    expect(cancel).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(1);
    vi.advanceTimersByTime(HIDDEN_FRAME_MS);
    expect(told).toEqual([1]);
    // nothing waiting: the page going out of sight asks for nothing
    document.dispatchEvent(new Event("visibilitychange"));
    expect(vi.getTimerCount()).toBe(0);
    off();
  });

  it("listens to the store only while something listens to it, and leaves nothing behind", () => {
    const add = vi.spyOn(document, "addEventListener");
    const remove = vi.spyOn(document, "removeEventListener");
    const { store, listeners, set } = counter();
    const frames = chatFrames(store);
    expect(listeners.size).toBe(0);
    // nobody listening: the store's own state, always
    set(1);
    expect(frames.get()).toBe(1);
    expect(vi.getTimerCount()).toBe(0);
    const a = vi.fn();
    const b = vi.fn();
    const offA = frames.subscribe(a);
    const offB = frames.subscribe(b);
    expect(listeners.size).toBe(1);
    expect(add.mock.calls.filter(([type]) => type === "visibilitychange")).toHaveLength(1);
    set(2);
    frame();
    expect(a).toHaveBeenCalledWith(2);
    expect(b).toHaveBeenCalledWith(2);
    offA();
    offA();
    expect(listeners.size).toBe(1);
    set(3);
    // the last one leaves with a frame waiting: it is cancelled
    expect(vi.getTimerCount()).toBe(1);
    offB();
    expect(vi.getTimerCount()).toBe(0);
    expect(listeners.size).toBe(0);
    expect(remove.mock.calls.filter(([type]) => type === "visibilitychange")).toHaveLength(1);
    frame();
    expect(a).toHaveBeenCalledTimes(1);
    expect(b).toHaveBeenCalledTimes(1);
    expect(frames.get()).toBe(3);
    // and it can be listened to again
    const again = vi.fn();
    const off = frames.subscribe(again);
    expect(listeners.size).toBe(1);
    set(4);
    frame();
    expect(again).toHaveBeenCalledWith(4);
    off();
    expect(listeners.size).toBe(0);
  });

  it("lives with a store that calls its listener, or moves on, while it is being subscribed to", () => {
    let value = 0;
    const eager: ChatSource<number> = {
      get: () => value,
      subscribe(listener) {
        value = 1;
        listener(value);
        return () => {};
      },
    };
    const frames = chatFrames(eager);
    const told: number[] = [];
    const off = frames.subscribe((n) => told.push(n));
    expect(told).toEqual([]);
    frame();
    expect(told).toEqual([1]);
    expect(frames.get()).toBe(1);
    off();
    // one that moves on without saying so
    let silent = 0;
    const quiet = chatFrames<number>({
      get: () => silent,
      subscribe() {
        silent = 5;
        return () => {};
      },
    });
    const heard: number[] = [];
    const offQuiet = quiet.subscribe((n) => heard.push(n));
    frame();
    expect(heard).toEqual([5]);
    offQuiet();
  });

  it("lets a listener leave, or take another with it, while it is being told", () => {
    const { store, set } = counter();
    const frames = chatFrames(store);
    const second = vi.fn();
    let offSecond = () => {};
    const offFirst = frames.subscribe(() => {
      offFirst();
      offSecond();
    });
    offSecond = frames.subscribe(second);
    set(1);
    frame();
    expect(second).not.toHaveBeenCalled();
  });

  it("works where there are no frames at all", () => {
    vi.stubGlobal("requestAnimationFrame", undefined);
    const { store, set } = counter();
    const frames = chatFrames(store);
    const told: number[] = [];
    const off = frames.subscribe((n) => told.push(n));
    set(1);
    set(2);
    vi.advanceTimersByTime(16);
    expect(told).toEqual([2]);
    off();
    vi.unstubAllGlobals();
  });

  it("shows a real chat store's last state", () => {
    const chat = createAcpChat();
    const frames = chatFrames(chat);
    const told: ChatState[] = [];
    const off = frames.subscribe((state) => told.push(state));
    chat.start({ sessionId: "s1" });
    for (let i = 0; i < 20; i++)
      chat.sessionUpdate({
        sessionId: "s1",
        update: { sessionUpdate: "agent_message_chunk", content: { type: "text", text: `w${i} ` }, messageId: "m1" },
      });
    frame();
    expect(told).toHaveLength(1);
    expect(told[0]).toBe(chat.get());
    off();
  });
});
