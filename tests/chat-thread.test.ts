// @vitest-environment jsdom
// The transcript: where chatThread puts each item, what it remembers between calls, and what attachChat does with
// presses and with focus. Views are read as VNodes; the controller runs on a real jsdom page.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { flushSync, mount as mountSvelte, unmount } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";
import {
  appendChunk,
  createChatState,
  endTurn,
  openQuestion,
  settleQuestion,
  startTurn,
  upsertTool,
  type ChatAnswer,
  type ChatEnd,
  type ChatItem,
  type ChatMessage,
  type ChatNotice,
  type ChatQuestion,
  type ChatState,
  type ChatThought,
  type ChatTool,
} from "../src/core/chat/chat-model";
import { ANSWER_GUARD_MS } from "../src/core/chat/chat-question";
import {
  attachChat,
  chatContinues,
  chatThread,
  createThreadCache,
  openErrors,
  questionCard,
  questionControl,
  heldEdited,
  heldExpanded,
  heldInvalid,
  questionErrors,
  questionHeld,
  threadHeld,
  withErrors,
  withoutError,
  type ChatErrors,
  type ChatHandlers,
  type ChatThreadProps,
} from "../src/core/chat/chat-thread";
import { attachCopy } from "../src/core/ui/code-block";
import type { SchemaField } from "../src/core/ui/schema-fields";
import { toHtml, type VChild, type VNode } from "../src/core/vnode";
import { render } from "../src/react/view";
import View from "../src/svelte/View.svelte";
import { reactive } from "./fixtures/props.svelte";

/* ── reading a VNode tree ── */

type Path = { node: VNode; ancestors: VNode[] };

function walk(root: VChild, visit: (found: Path) => void, ancestors: VNode[] = []): void {
  if (typeof root === "string") return;
  visit({ node: root, ancestors });
  for (const child of root.children) walk(child, visit, [...ancestors, root]);
}
function all(root: VChild, test: (node: VNode) => boolean): Path[] {
  const out: Path[] = [];
  walk(root, (found) => test(found.node) && out.push(found));
  return out;
}
const one = (root: VChild, test: (node: VNode) => boolean): Path => {
  const found = all(root, test);
  expect(found.length, "exactly one match").toBe(1);
  return found[0];
};
const attr = (name: string, value?: string) => (node: VNode) =>
  value === undefined ? name in node.attrs : node.attrs[name] === value;
const text = (node: VChild): string => (typeof node === "string" ? node : node.children.map(text).join(""));
const classes = (node: VNode) => String(node.attrs.class ?? "").split(/\s+/);
/** Every class in the tree that starts an animation, one entry per element that carries it. */
const moving = (root: VChild): string[] => {
  const out: string[] = [];
  walk(root, ({ node }) => out.push(...classes(node).filter((name) => /^(animate-|tx-belt$)/.test(name))));
  return out;
};
/** The rows of a thread: its `<li>` children. */
const rows = (root: VNode) => root.children as VNode[];
/** `kind:id` of each row, in order: what the list is made of. */
const shape = (root: VNode) =>
  rows(root).map((row) => [row.attrs["data-item"], row.attrs["data-id"]].filter(Boolean).join(":"));
const rowOf = (root: VNode, id: string) => rows(root).find((row) => row.attrs["data-id"] === id)!;
const primaryButtons = (root: VChild) =>
  all(root, (node) => node.tag === "button" && classes(node).includes("bg-signal"));

/* ── fixtures ── */

const P = "chat";
const message = (id: string, said: string, more: Partial<ChatMessage> = {}): ChatMessage => ({
  kind: "message",
  id,
  from: "agent",
  parts: [{ type: "text", text: said }],
  ...more,
});
const user = (id: string, said: string, more: Partial<ChatMessage> = {}) =>
  message(id, said, { from: "user", ...more });
const thought = (id: string, more: Partial<ChatThought> = {}): ChatThought => ({
  kind: "thought",
  id,
  text: "Look at the tests first.",
  ...more,
});
const tool = (id: string, more: Partial<ChatTool> = {}): ChatTool => ({
  kind: "tool",
  id,
  toolCallId: `call-${id}`,
  title: `Run ${id}`,
  toolKind: "execute",
  status: "done",
  reported: "done",
  content: [],
  locations: [],
  ...more,
});
const allow = [
  { id: "yes", label: "Allow", intent: "allow" as const },
  { id: "no", label: "Reject", intent: "reject" as const },
];
const question = (id: string, more: Partial<ChatQuestion> = {}): ChatQuestion => ({
  kind: "question",
  id,
  title: `Allow ${id}?`,
  ask: { type: "options", options: allow },
  status: "blocked",
  ...more,
});
const notice = (id: string, more: Partial<ChatNotice> = {}): ChatNotice => ({
  kind: "notice",
  id,
  status: "idle",
  title: "Stopped",
  ...more,
});
const nameField: SchemaField = { type: "text", key: "name", label: "Branch name", required: true };
const thread = (items: ChatItem[], more: Partial<ChatThreadProps> = {}) =>
  chatThread({ items, turn: "idle", idPrefix: P, ...more });

/* ── the list ── */

describe("chatThread: the list", () => {
  it("is a plain list: no role, no tab stop, not a live region, one keyed row per item", () => {
    const view = thread([user("m1", "Run the tests"), message("m2", "Done."), notice("n3")], { label: "Conversation" });
    expect(view.tag).toBe("ol");
    expect(view.attrs).toMatchObject({ "data-chat": "", "data-part": "items", "aria-label": "Conversation" });
    expect(view.attrs.role).toBeUndefined();
    expect(view.attrs.tabindex).toBeUndefined();
    expect(shape(view)).toEqual(["message:m1", "author", "message:m2", "notice:n3"]);
    for (const row of rows(view)) expect(row.tag).toBe("li");
    expect(rows(view).map((row) => row.key)).toEqual(["m1", "author:m2", "m2", "n3"]);
    // nothing in a transcript speaks by itself: what happens is announced once, elsewhere
    expect(all(view, (node) => "aria-live" in node.attrs)).toEqual([]);
    expect(all(view, (node) => ["alert", "status", "log"].includes(String(node.attrs.role)))).toEqual([]);
    expect(thread([]).attrs["aria-label"]).toBeUndefined();
  });

  it("draws each kind with its own view", () => {
    const view = thread([
      user("m1", "**as typed**"),
      thought("th2"),
      tool("t3"),
      message("m4", "It **works**."),
      question("q5"),
      notice("n6", { status: "failed", title: "The turn failed", detail: "Connection reset" }),
    ]);
    expect(text(one(rowOf(view, "m1"), attr("data-role", "user")).node)).toBe("You**as typed**");
    expect(one(rowOf(view, "th2"), (node) => node.tag === "details").node).toBeTruthy();
    expect(one(rowOf(view, "t3"), attr("data-tool", "t3")).node.attrs["data-status"]).toBe("done");
    expect(one(rowOf(view, "m4"), (node) => node.tag === "strong").node.children).toEqual(["works"]);
    expect(one(rowOf(view, "q5"), attr("data-question", "q5")).node.attrs.role).toBe("group");
    const callout = rowOf(view, "n6").children[0] as VNode;
    expect(callout.attrs.role).toBeUndefined();
    expect(classes(callout)).toContain("border-fail");
    expect(text(callout)).toBe("Failed: The turn failedConnection reset");
  });

  it("skips what is not an item, and an id that was already drawn", () => {
    const odd = [
      null,
      "text",
      { kind: "message" },
      { kind: "banner", id: "b1" },
      message("m1", "First"),
      message("m1", "Again"),
      tool("t2", { status: "nonsense" as never, title: 7 as never }),
      notice("n3", { title: 5 as never, status: "weird" as never }),
    ] as unknown as ChatItem[];
    const view = thread(odd);
    expect(shape(view)).toEqual(["author", "message:m1", "tool:t2", "notice:n3"]);
    expect(text(rowOf(view, "m1"))).toBe("First");
    expect(text(rowOf(view, "n3"))).toBe("Idle: Notice");
    expect(() => thread(undefined as unknown as ChatItem[])).not.toThrow();
    expect(() => toHtml(view)).not.toThrow();
  });

  it("keeps every row's key its own when an id reads like a key the thread makes", () => {
    // only a hand-made transcript has such ids; a renderer must still never see one key twice
    const odd = [message("author:m3", "One"), user("m2", "Go"), message("m3", "Two"), message("empty", "Three")];
    const cache = createThreadCache();
    const view = chatThread({ items: odd, turn: "idle", idPrefix: P, cache });
    const keys = rows(view).map((row) => row.key);
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys.filter((key) => key === "author:m3")).toHaveLength(1);
    expect(shape(view).filter((name) => name.startsWith("message:"))).toEqual([
      "message:author:m3",
      "message:m2",
      "message:m3",
      "message:empty",
    ]);
    // and its memory does not take one row for the other
    expect(chatThread({ items: [...odd], turn: "idle", idPrefix: P, cache })).toBe(view);
    expect(toHtml(view)).toBe(toHtml(chatThread({ items: odd, turn: "idle", idPrefix: P })));
    for (const id of ["activity", "empty"]) {
      const running = chatThread({ items: [user(id, "Go")], turn: "running", idPrefix: P });
      const all = rows(running).map((row) => row.key);
      expect(new Set(all).size).toBe(all.length);
    }
  });

  it("writes out marks that would reorder a notice or the agent's name", () => {
    const view = thread([notice("n1", { title: "a‮gnp.exe", detail: "see ⁦x" }), message("m2", "Hi")], {
      agent: { name: "Cl‮aude" },
    });
    expect(text(rowOf(view, "n1"))).toBe("Idle: a<U+202E>gnp.exesee <U+2066>x");
    expect(text(one(view, attr("data-part", "name")).node)).toBe("Cl<U+202E>aude");
  });
});

/* ── who is speaking ── */

describe("chatThread: the agent's name", () => {
  const authorRows = (view: VNode) => rows(view).filter((row) => row.attrs["data-item"] === "author");

  it("stands before the agent's first row, whatever kind that row is, and once per exchange", () => {
    const view = thread(
      [
        thought("th1"),
        message("m2", "Hello"),
        user("m3", "Run the tests"),
        tool("t4"),
        tool("t5"),
        message("m6", "Passed."),
        user("m7", "Thanks"),
        question("q8"),
      ],
      { agent: { name: "Claude Code" } },
    );
    expect(shape(view)).toEqual([
      "author",
      "thought:th1",
      "message:m2",
      "message:m3",
      "author",
      "tool:t4",
      "tool:t5",
      "message:m6",
      "message:m7",
      "author",
      "question:q8",
    ]);
    expect(authorRows(view).map((row) => row.key)).toEqual(["author:th1", "author:t4", "author:q8"]);
    for (const row of authorRows(view)) {
      expect(text(one(row, attr("data-part", "name")).node)).toBe("Claude Code");
      const plate = one(row, (node) => node.tag === "svg").node;
      // never active in the thread: the header's lamp says whether the agent works
      expect(classes(plate)).toContain("text-ink");
      expect(classes(plate)).not.toContain("text-signal");
      expect(classes(plate)).toContain("size-3.5");
    }
  });

  it("is not put above a notice, and a notice does not end the agent's run", () => {
    const view = thread([user("m1", "Go"), notice("n2"), message("m3", "On it"), notice("n4"), tool("t5")]);
    expect(shape(view)).toEqual(["message:m1", "notice:n2", "author", "message:m3", "notice:n4", "tool:t5"]);
    expect(shape(thread([user("m1", "Go"), notice("n2")]))).toEqual(["message:m1", "notice:n2"]);
  });

  it('reads "Agent" when the agent has no name', () => {
    expect(text(one(thread([message("m1", "Hi")]), attr("data-part", "name")).node)).toBe("Agent");
    expect(text(one(thread([message("m1", "Hi")], { agent: { name: "  " } }), attr("data-part", "name")).node)).toBe(
      "Agent",
    );
  });

  it("is not put above what stands inside a tool", () => {
    const view = thread([user("m1", "Go"), tool("t2"), message("m3", "inside", { parentId: "t2" })]);
    expect(shape(view)).toEqual(["message:m1", "author", "tool:t2"]);
  });
});

/* ── what stands inside what ── */

describe("chatThread: nesting", () => {
  const holder = (view: VChild, id: string) =>
    one(view, attr("data-tool", id)).node.children.length > 0 &&
    all(one(view, attr("data-tool", id)).node, attr("data-part", "children"))[0]?.node;
  /** The ids of what stands directly inside a tool, in order. */
  const insideOf = (view: VChild, id: string) => {
    const found = holder(view, id);
    return found ? found.children.map((child) => (child as VNode).key) : [];
  };

  it("draws an item with a parentId inside its tool, in order, and a nested tool without a frame", () => {
    const view = thread([
      tool("t1", { title: "Task: refactor", toolKind: "think" }),
      message("m2", "Reading the module", { parentId: "t1" }),
      tool("t3", { parentId: "t1" }),
      thought("th4", { parentId: "t1" }),
      message("m5", "outside"),
    ]);
    expect(shape(view)).toEqual(["author", "tool:t1", "message:m5"]);
    expect(insideOf(view, "t1")).toEqual(["m2", "t3", "th4"]);
    const outer = one(view, attr("data-tool", "t1")).node;
    const inner = one(view, attr("data-tool", "t3")).node;
    expect(classes(outer)).toContain("border");
    expect(classes(inner)).not.toContain("border");
    // what is nested stands in the part that opens, never among the rows
    expect(one(view, attr("data-tool", "t3")).ancestors.some((node) => node.tag === "details")).toBe(true);
  });

  it("draws an orphan at the top level, where its parent would have put it", () => {
    const view = thread([message("m1", "from a subagent", { parentId: "t9" }), tool("t2", { parentId: "t9" })]);
    expect(shape(view)).toEqual(["author", "message:m1", "tool:t2"]);
    // a parent that is not a tool holds nothing
    const odd = thread([message("m1", "Hi"), message("m2", "under a message", { parentId: "m1" })]);
    expect(shape(odd)).toEqual(["author", "message:m1", "message:m2"]);
  });

  it("puts a child that arrived before its parent inside the parent once it is there", () => {
    const child = message("m1", "early", { parentId: "t2" });
    expect(shape(thread([child]))).toEqual(["author", "message:m1"]);
    const view = thread([child, tool("t2")]);
    expect(shape(view)).toEqual(["author", "tool:t2"]);
    expect(insideOf(view, "t2")).toEqual(["m1"]);
  });

  it("brings the children of a parent that was removed back to the top level", () => {
    const kids = [message("m2", "one", { parentId: "t1" }), tool("t3", { parentId: "t1" })];
    const cache = createThreadCache();
    const before = thread([tool("t1"), ...kids], { cache });
    expect(shape(before)).toEqual(["author", "tool:t1"]);
    const after = thread(kids, { cache });
    expect(shape(after)).toEqual(["author", "message:m2", "tool:t3"]);
    // at the top level a tool has its frame again
    expect(classes(one(after, attr("data-tool", "t3")).node)).toContain("border");
  });

  it.each([1, 2, 50])("draws a circle of %i tools once each, opened at its first tool", (length) => {
    const ids = Array.from({ length }, (_, i) => `t${i + 1}`);
    // each tool runs inside the next one, and the last inside the first
    const circle = ids.map((id, i) => tool(id, { parentId: ids[(i + 1) % length] }));
    const items = [...circle, message("m0", "inside the first", { parentId: "t1" })];
    const started = performance.now();
    const view = thread(items);
    expect(performance.now() - started).toBeLessThan(1000);
    expect(shape(view)).toEqual(["author", "tool:t1"]);
    for (const id of ids) expect(all(view, attr("data-tool", id))).toHaveLength(1);
    expect(all(view, attr("data-role", "agent"))).toHaveLength(1);
    // t1 is the outermost; the tool that names it as its parent stands directly inside it
    if (length > 1) expect(insideOf(view, "t1")).toContain(`t${length}`);
    expect(() => toHtml(view)).not.toThrow();
  });

  it("opens a circle that hangs under a sound tool, and one a question points into", () => {
    const items = [
      tool("t1"),
      tool("t2", { parentId: "t3" }),
      tool("t3", { parentId: "t2" }),
      tool("t4", { parentId: "t1" }),
      question("q5", { toolId: "t3" }),
    ];
    const view = thread(items);
    expect(shape(view)).toEqual(["author", "tool:t1", "tool:t2"]);
    expect(insideOf(view, "t2")).toEqual(["t3"]);
    expect(insideOf(view, "t1")).toEqual(["t4"]);
    // the question about t3 is drawn in t2's block, which the circle was opened at
    const card = one(view, attr("data-question", "q5"));
    expect(card.ancestors.map((node) => node.attrs["data-tool"]).filter(Boolean)).toEqual(["t2"]);
  });
});

/* ── questions ── */

describe("chatThread: where a question is drawn", () => {
  it("gives a question that names no tool, or a tool that is not there, its own row", () => {
    const view = thread([question("q1"), question("q2", { toolId: "t9" })]);
    expect(shape(view)).toEqual(["author", "question:q1", "question:q2"]);
    const card = one(view, attr("data-question", "q1")).node;
    // on its own it is the plate
    expect(classes(card)).toContain("shadow-plate");
  });

  it("draws a question about a tool in that tool's block, after the evidence and outside it", () => {
    const view = thread([
      tool("t1", { title: "Edit src/a.ts", toolKind: "edit", status: "blocked", output: "diff" }),
      message("m2", "Waiting"),
      question("q3", { toolId: "t1", title: "Edit src/a.ts" }),
    ]);
    expect(shape(view)).toEqual(["author", "tool:t1", "message:m2"]);
    const card = one(view, attr("data-question", "q3"));
    expect(card.node.key).toBe("q3");
    expect(card.ancestors.some((node) => node.tag === "details")).toBe(false);
    const block = one(view, attr("data-tool", "t1")).node;
    const parts = (block.children as VNode[]).map((child) => child.key);
    expect(parts.indexOf("questions")).toBeGreaterThan(parts.indexOf("detail"));
    // in a tool's block the block is the frame
    expect(classes(card.node)).not.toContain("shadow-plate");
    // and the evidence is asked open
    expect(one(block, (node) => node.tag === "details" && node.key === "detail").node.attrs.open).toBe("");
  });

  it.each([1, 2, 3])(
    "draws a question about a tool %i level(s) deep in the outermost tool's block, never inside a details",
    (depth) => {
      const items: ChatItem[] = [tool("t0", { title: "Task", toolKind: "think", status: "blocked" })];
      for (let i = 1; i <= depth; i++)
        items.push(tool(`t${i}`, { parentId: `t${i - 1}`, title: `Step ${i}`, status: "blocked" }));
      items.push(message("m8", "between"), question("q9", { toolId: `t${depth}`, title: "Run rm -rf build?" }));
      const view = thread(items);
      expect(shape(view)).toEqual(["author", "tool:t0", "message:m8"]);
      const card = one(view, attr("data-question", "q9"));
      expect(card.ancestors.filter((node) => node.tag === "details")).toEqual([]);
      // directly in the outermost block's questions, which come after its disclosure
      const tools = card.ancestors.map((node) => node.attrs["data-tool"]).filter(Boolean);
      expect(tools).toEqual(["t0"]);
      const block = one(view, attr("data-tool", "t0")).node;
      const parts = (block.children as VNode[]).map((child) => child.key);
      expect(parts.slice(parts.indexOf("detail"))).toEqual(["detail", "questions"]);
      // it says which tool it is about: the nested one, by its title
      expect(text(one(card.node, attr("data-part", "tool")).node)).toBe(`Step ${depth}`);
      // every disclosure on the way down to the tool is asked open
      for (let i = 0; i <= depth; i++) {
        const detail = all(one(view, attr("data-tool", `t${i}`)).node, (node) => node.tag === "details")[0];
        if (i < depth) expect(detail.node.attrs.open, `t${i}`).toBe("");
      }
      // the nested tools themselves hold no card
      for (let i = 1; i <= depth; i++) {
        const nested = one(view, attr("data-tool", `t${i}`)).node;
        expect((nested.children as VNode[]).some((child) => child.key === "questions")).toBe(false);
      }
    },
  );

  it("keeps the record where the card was, for the whole life of the question", () => {
    const base = [tool("t1", { output: "x" }), tool("t2", { parentId: "t1" })];
    const open = thread([...base, question("q3", { toolId: "t2" })]);
    const ended = thread([
      ...base,
      question("q3", {
        toolId: "t2",
        status: "done",
        outcome: "answered",
        answer: { type: "option", optionId: "yes" },
      }),
    ]);
    for (const view of [open, ended]) {
      const card = one(view, attr("data-question", "q3"));
      expect(card.ancestors.map((node) => node.attrs["data-tool"]).filter(Boolean)).toEqual(["t1"]);
      expect(card.ancestors.some((node) => node.tag === "details")).toBe(false);
      expect(card.node.key).toBe("q3");
    }
    expect(one(ended, attr("data-question", "q3")).node.attrs["data-outcome"]).toBe("answered");
    // an answered permission keeps the evidence open
    expect(one(ended, (node) => node.tag === "details" && node.key === "detail").node.attrs.open).toBe("");
  });

  it("draws several questions about one tool in the order they were asked", () => {
    const view = thread([
      tool("t1"),
      tool("t2", { parentId: "t1" }),
      question("q3", { toolId: "t2" }),
      question("q4", { toolId: "t1" }),
    ]);
    const held = one(view, attr("data-part", "questions")).node;
    expect((held.children as VNode[]).map((child) => child.key)).toEqual(["q3", "q4"]);
  });
});

describe("chatThread: the primary action", () => {
  it("is held by the oldest open question only, and moves on when that one settles", () => {
    let state = createChatState();
    state = startTurn(state, 1, [{ type: "text", text: "Go" }]);
    state = upsertTool(state, { toolCallId: "a", title: "Edit a.ts", toolKind: "edit", status: "running" });
    state = openQuestion(state, { title: "Edit a.ts", ask: { type: "options", options: allow }, toolId: "t2" });
    state = openQuestion(state, { title: "Use the network?", ask: { type: "options", options: allow } });
    state = openQuestion(state, { title: "Branch name", ask: { type: "form", fields: [nameField] } });
    const [first, second, third] = state.items.filter((item) => item.kind === "question").map((item) => item.id);

    const steps: ChatState[] = [state];
    state = settleQuestion(state, first, "answered", { type: "option", optionId: "yes" });
    steps.push(state);
    state = settleQuestion(state, second, "withdrawn");
    steps.push(state);
    const holders = steps.map((step) => {
      const view = thread(step.items, { turn: step.turn });
      const buttons = primaryButtons(view);
      // exactly one primary button in the transcript at every step
      expect(buttons).toHaveLength(1);
      return buttons[0].ancestors.find((node) => "data-question" in node.attrs)!.attrs["data-question"];
    });
    expect(holders).toEqual([first, second, third]);
    // the last one is a form: its primary button is the one that sends it
    const sent = primaryButtons(thread(state.items, { turn: state.turn }))[0].node;
    expect(sent.attrs.type).toBe("submit");
    state = settleQuestion(state, third, "declined", { type: "decline" });
    expect(primaryButtons(thread(state.items, { turn: state.turn }))).toEqual([]);
  });

  it("is not given to a question that waits on a page, nor to one that has ended", () => {
    const page: ChatQuestion = question("q1", {
      ask: { type: "url", url: "https://example.com/login", host: "example.com" },
      status: "queued",
      outcome: "awaiting",
    });
    const view = thread([page, question("q2")]);
    const holder = primaryButtons(view).map(
      (found) => found.ancestors.find((node) => "data-question" in node.attrs)!.attrs["data-question"],
    );
    expect(holder).toEqual(["q2"]);
  });
});

describe("chatThread: what is passed down", () => {
  const form = question("q1", { title: "Name the branch", ask: { type: "form", fields: [nameField] } });

  it("draws a question's mistakes under its own fields only", () => {
    const other = question("q2", { title: "Name the tag", ask: { type: "form", fields: [nameField] } });
    const view = thread([form, other], { errors: { q2: { name: "Enter an answer" } } });
    const cards = ["q1", "q2"].map((id) => one(view, attr("data-question", id)).node);
    expect(all(cards[0], attr("data-part", "error"))).toEqual([]);
    expect(text(one(cards[1], attr("data-part", "error")).node)).toContain("Enter an answer");
    // inherited names are not question ids
    expect(() => thread([question("constructor"), form], { errors: {} })).not.toThrow();
  });

  it("lifts the limits of the items named in `expanded`, at any depth", () => {
    const long = Array.from({ length: 300 }, (_, i) => `line ${i}`).join("\n");
    const items = [tool("t1"), tool("t2", { parentId: "t1", output: long }), tool("t3", { output: long })];
    const clamped = thread(items);
    expect(all(clamped, attr("data-expand", "t2"))).toHaveLength(1);
    expect(all(clamped, attr("data-expand", "t3"))).toHaveLength(1);
    const lifted = thread(items, { expanded: new Set(["t2"]) });
    expect(all(lifted, attr("data-expand", "t2"))).toEqual([]);
    expect(all(lifted, attr("data-expand", "t3"))).toHaveLength(1);
  });

  it("gives every thread on a page its own ids, and every reference an element to point at", () => {
    const items = [
      form,
      tool("t2", { output: "x" }),
      question("q3", { toolId: "t2" }),
      question("q4", {
        title: "Pick",
        detail: "One of these",
        ask: {
          type: "form",
          fields: [
            { type: "select", key: "pick", label: "Pick", required: false, options: [{ value: "a", label: "A" }] },
            { type: "boolean", key: "sure", label: "Sure", required: false },
          ],
        },
      }),
    ];
    const page = document.createElement("div");
    page.innerHTML =
      toHtml(chatThread({ items, turn: "idle", idPrefix: "left", errors: { q1: { name: "Enter an answer" } } })) +
      toHtml(chatThread({ items, turn: "idle", idPrefix: "right", errors: { q1: { name: "Enter an answer" } } }));
    document.body.append(page);
    try {
      const ids = [...page.querySelectorAll("[id]")].map((el) => el.id);
      expect(ids.length).toBeGreaterThan(10);
      expect(new Set(ids).size).toBe(ids.length);
      expect(ids.every((id) => id.startsWith("left-") || id.startsWith("right-"))).toBe(true);
      let references = 0;
      for (const name of ["for", "aria-labelledby", "aria-describedby", "aria-controls", "aria-errormessage"])
        for (const el of page.querySelectorAll(`[${name}]`))
          for (const id of el.getAttribute(name)!.split(/\s+/).filter(Boolean)) {
            references++;
            const target = document.getElementById(id);
            expect(target, `${name}="${id}"`).not.toBeNull();
            // and it points into its own thread
            expect(target!.closest("[data-chat]")).toBe(el.closest("[data-chat]"));
          }
      expect(references).toBeGreaterThan(8);
    } finally {
      page.remove();
    }
  });
});

/* ── work, and the lack of it ── */

describe("chatThread: showing work", () => {
  const activity = (view: VNode) => rows(view).filter((row) => row.attrs["data-item"] === "activity");

  it("marks where output will appear while a turn runs and nothing else shows it", () => {
    const waiting = thread([user("m1", "Go")], { turn: "running" });
    expect(shape(waiting)).toEqual(["message:m1", "activity"]);
    const row = activity(waiting)[0];
    expect(row.key).toBe("activity");
    expect(moving(row)).toEqual(["animate-blink"]);
    expect(text(row)).toBe("Working");
    expect(classes(one(row, (node) => text(node) === "Working" && node.tag === "span").node)).toContain("sr-only");
    // between a finished tool and the next piece of text
    expect(activity(thread([user("m1", "Go"), tool("t2")], { turn: "running" }))).toHaveLength(1);
    expect(activity(thread([user("m1", "Go"), tool("t2", { status: "queued" })], { turn: "running" }))).toHaveLength(1);
    // with nothing at all yet
    expect(shape(thread([], { turn: "running" }))).toEqual(["activity"]);
  });

  it("leaves the mark out when something already shows work, or the reader is the one waited on", () => {
    const cases: ChatItem[][] = [
      [user("m1", "Go"), message("m2", "Typing", { live: true })],
      [user("m1", "Go"), thought("th2", { live: true })],
      [user("m1", "Go"), tool("t2", { status: "running" })],
      [user("m1", "Go"), tool("t2"), tool("t3", { parentId: "t2", status: "running" })],
      [user("m1", "Go"), tool("t2"), message("m3", "sub", { parentId: "t2", live: true })],
      [user("m1", "Go"), question("q2")],
      [user("m1", "Go"), tool("t2", { status: "blocked" }), question("q3", { toolId: "t2" })],
    ];
    for (const items of cases)
      expect(activity(thread(items, { turn: "running" })), JSON.stringify(shape(thread(items)))).toEqual([]);
    // a dropped tool does not move, so it does not stand in for the mark
    expect(activity(thread([tool("t1", { status: "running", dropped: true })], { turn: "running" }))).toHaveLength(1);
    // and never without a turn
    for (const turn of ["idle", "failed", "done", "blocked", "queued"] as const)
      expect(activity(thread([user("m1", "Go")], { turn }))).toEqual([]);
  });

  it("says so when there is nothing to show", () => {
    const view = thread([]);
    expect(shape(view)).toEqual(["empty"]);
    expect(text(view)).toBe("No messages yet");
    expect(classes(rows(view)[0].children[0] as VNode)).toContain("tx-dots");
    expect(text(thread([], { empty: "Ask the agent something" }))).toBe("Ask the agent something");
    expect(moving(view)).toEqual([]);
  });

  it("keeps to the motion budget on a busy turn: one cursor, one mark per running tool", () => {
    let state = createChatState();
    state = startTurn(state, 1, [{ type: "text", text: "Refactor" }]);
    state = appendChunk(state, "thought", { type: "text", text: "Plan." });
    state = upsertTool(state, { toolCallId: "a", title: "Read a.ts", toolKind: "read", status: "done" });
    state = upsertTool(state, { toolCallId: "b", title: "Task", toolKind: "think", status: "running" });
    state = upsertTool(state, {
      toolCallId: "c",
      title: "npm test",
      toolKind: "execute",
      status: "running",
      parentId: "t4",
    });
    state = upsertTool(state, { toolCallId: "d", title: "Edit b.ts", toolKind: "edit", status: "queued" });
    state = appendChunk(state, "agent", { type: "text", text: "Working on it" });
    const view = thread(state.items, { turn: state.turn });
    expect(moving(view).sort()).toEqual(["animate-belt", "animate-belt", "animate-blink"]);
    // a question stops nothing that is running, and adds nothing that moves
    state = openQuestion(state, { title: "Edit b.ts", ask: { type: "options", options: allow }, toolId: "t6" });
    expect(moving(thread(state.items, { turn: state.turn })).sort()).toEqual(["animate-belt", "animate-belt"]);
  });

  const ends: [string, ChatEnd][] = [
    ["end_turn", { kind: "stop", reason: "end_turn" }],
    ["max_tokens", { kind: "stop", reason: "max_tokens" }],
    ["max_turn_requests", { kind: "stop", reason: "max_turn_requests" }],
    ["refusal", { kind: "stop", reason: "refusal" }],
    ["cancelled", { kind: "stop", reason: "cancelled" }],
    ["an unknown reason", { kind: "stop", reason: "tired" }],
    ["an error", { kind: "error", message: "Connection reset" }],
  ];
  it.each(ends)("shows nothing moving once the turn has ended with %s", (_name, end) => {
    let state = createChatState();
    state = startTurn(state, 1, [{ type: "text", text: "Refactor" }]);
    state = upsertTool(state, { toolCallId: "a", title: "Task", toolKind: "think", status: "running" });
    state = upsertTool(state, {
      toolCallId: "b",
      title: "npm test",
      toolKind: "execute",
      status: "running",
      parentId: "t2",
    });
    state = appendChunk(state, "thought", { type: "text", text: "Hm." }, { parentId: "t2" });
    state = appendChunk(state, "agent", { type: "text", text: "Half a sen" });
    const cache = createThreadCache();
    expect(moving(thread(state.items, { turn: state.turn, cache })).length).toBeGreaterThan(0);
    state = endTurn(state, 1, end);
    expect(state.turn).not.toBe("running");
    const view = thread(state.items, { turn: state.turn, cache });
    expect(moving(view).filter((name) => name !== "animate-enter")).toEqual([]);
    expect(all(view, attr("data-part", "cursor"))).toEqual([]);
    expect(rows(view).some((row) => row.attrs["data-item"] === "activity")).toBe(false);
  });

  it("does not let a cursor blink on a chat where no turn runs, whatever an item says", () => {
    const items = [message("m1", "Typing", { live: true }), tool("t2"), thought("th3", { live: true, parentId: "t2" })];
    expect(all(thread(items, { turn: "running" }), attr("data-part", "cursor"))).toHaveLength(2);
    for (const turn of ["idle", "failed"] as const) {
      const view = thread(items, { turn });
      expect(all(view, attr("data-part", "cursor"))).toEqual([]);
      expect(text(one(view, attr("data-part", "label")).node)).toBe("Thought");
    }
  });

  it("shows a tool the agent reports running after its turn as the model has it, and adds nothing of its own", () => {
    // the model stops what a turn left unfinished; a tool the agent reports on again afterwards is running again
    let state = startTurn(createChatState(), 1, [{ type: "text", text: "Go" }]);
    state = upsertTool(state, { toolCallId: "c1", title: "Watch the build", toolKind: "execute", status: "running" });
    state = endTurn(state, 1, { kind: "stop", reason: "end_turn" });
    expect(moving(thread(state.items, { turn: state.turn }))).toEqual([]);
    state = upsertTool(state, { toolCallId: "c1", status: "running" });
    expect(state.turn).toBe("idle");
    const view = thread(state.items, { turn: state.turn });
    // the tool's own marks, as on any running tool: no mark of work for the chat, no cursor
    expect(moving(view)).toEqual(moving(thread([state.items[1]], { turn: "running" })));
    expect(shape(view)).not.toContain("activity");
    expect(all(view, attr("data-part", "cursor"))).toEqual([]);
  });
});

/* ── what a thread remembers ── */

/**
 * A transcript of `n` items the way a session makes them, through the model: prompts, thoughts, tools with output,
 * what a subagent said inside a tool, answers in Markdown, questions that were answered. It ends, with a turn in
 * flight, on a message that is still arriving.
 */
function session(n: number): ChatState {
  let state = createChatState();
  let turn = 0;
  let toolId = "";
  for (let i = 0; state.items.length < n - 1; i++) {
    const step = i % 6;
    if (step === 0) {
      if (turn > 0) state = endTurn(state, turn, { kind: "stop", reason: "end_turn" });
      state = startTurn(state, ++turn, [{ type: "text", text: `Do step ${i}` }]);
    } else if (step === 1)
      state = appendChunk(state, "thought", { type: "text", text: `Thinking about ${i}.` }, { messageId: `th${i}` });
    else if (step === 2) {
      state = upsertTool(state, {
        toolCallId: `call${i}`,
        title: `Read file${i}.ts`,
        toolKind: "read",
        status: "done",
        output: `line ${i}\nline`,
      });
      toolId = state.items[state.items.length - 1].id;
    } else if (step === 3)
      state = appendChunk(
        state,
        "agent",
        { type: "text", text: `Inside ${i}` },
        { messageId: `in${i}`, parentId: toolId },
      );
    else if (step === 4)
      state = appendChunk(
        state,
        "agent",
        { type: "text", text: `Step **${i}** is done.\n\n- one\n- two` },
        { messageId: `m${i}` },
      );
    else {
      state = openQuestion(state, { title: `Allow ${i}?`, ask: { type: "options", options: allow }, toolId });
      state = settleQuestion(state, state.items[state.items.length - 1].id, "answered", {
        type: "option",
        optionId: "yes",
      });
    }
  }
  if (state.turns.length === 0) state = startTurn(state, ++turn, []);
  state = appendChunk(state, "agent", { type: "text", text: "The last answer" }, { messageId: "last" });
  expect(state.items).toHaveLength(Math.max(n, 1));
  return state;
}

describe("chatThread: what it remembers", () => {
  const draw = (state: Pick<ChatState, "items" | "turn">, more: Partial<ChatThreadProps> = {}) =>
    chatThread({ items: state.items, turn: state.turn, idPrefix: P, ...more });
  /** The rows of `after` that are not the very objects `before` had in the same place. */
  const redrawn = (before: VNode, after: VNode) =>
    rows(after)
      .filter((row, i) => row !== rows(before)[i])
      .map((row) => row.attrs["data-id"] ?? row.attrs["data-item"]);

  it.each([1, 500, 5000])("draws one more chunk into a thread of %i items by drawing its last row only", (n) => {
    let state = session(n);
    const cache = createThreadCache();
    let started = performance.now();
    const before = draw(state, { cache });
    const cold = performance.now() - started;
    // the same props again: the same list
    expect(draw(state, { cache })).toBe(before);

    state = appendChunk(state, "agent", { type: "text", text: " grows" }, { messageId: "last" });
    started = performance.now();
    const after = draw(state, { cache });
    let warm = performance.now() - started;

    expect(after).not.toBe(before);
    expect(rows(after)).toHaveLength(rows(before).length);
    const last = rows(after).length - 1;
    // every other row is the identical object
    for (let i = 0; i < last; i++) expect(rows(after)[i], `row ${i}`).toBe(rows(before)[i]);
    expect(rows(after)[last]).not.toBe(rows(before)[last]);
    expect(text(rows(after)[last])).toBe("The last answer grows");
    expect(draw(state, { cache })).toBe(after);
    if (n >= 500) {
      // one drawing can be held up by anything (a collection, a busy machine): the best of a few is what it costs
      for (let i = 0; i < 8; i++) {
        state = appendChunk(state, "agent", { type: "text", text: " on" }, { messageId: "last" });
        started = performance.now();
        draw(state, { cache });
        warm = Math.min(warm, performance.now() - started);
      }
      // the cost is the tail's, not the transcript's (generous: the first drawing is some hundred times dearer)
      expect(warm).toBeLessThan(cold / 4);
      expect(warm).toBeLessThan(100);
    }
  });

  it("makes only a handful of new VNodes when a chunk arrives, whatever the transcript's length", () => {
    let state = session(500);
    const cache = createThreadCache();
    const before = draw(state, { cache });
    // a view drawn again would hand back a new object: count the objects that are new in the whole tree
    const known = new Set<VNode>();
    walk(before, ({ node }) => known.add(node));
    state = appendChunk(state, "agent", { type: "text", text: " grows" }, { messageId: "last" });
    const after = draw(state, { cache });
    const made: VNode[] = [];
    for (const row of rows(after)) if (!known.has(row)) walk(row, ({ node }) => !known.has(node) && made.push(node));
    // the row, the message in it, and the paragraph that grew: a handful, whatever the transcript's length
    expect(made.length).toBeGreaterThan(0);
    expect(made.length).toBeLessThan(12);
    expect(made[0].attrs["data-id"]).toBe(state.items[state.items.length - 1].id);
  });

  it("draws a tool's row again, and only that row, when something inside it changes", () => {
    let state = session(40);
    const cache = createThreadCache();
    const before = draw(state, { cache });
    const inner = state.items.find((item) => item.kind === "message" && item.parentId !== undefined) as ChatMessage;
    state = {
      ...state,
      items: state.items.map((item) =>
        item === inner ? { ...inner, parts: [{ type: "text", text: "Changed inside" }] } : item,
      ),
    };
    const after = draw(state, { cache });
    expect(redrawn(before, after)).toEqual([inner.parentId]);
    expect(text(one(after, attr("data-tool", inner.parentId!)).node)).toContain("Changed inside");
  });

  it("draws a question again when it gains or loses the primary action, and leaves the rest", () => {
    let state = createChatState();
    state = startTurn(state, 1, [{ type: "text", text: "Go" }]);
    state = openQuestion(state, { title: "First?", ask: { type: "options", options: allow } });
    state = openQuestion(state, { title: "Second?", ask: { type: "options", options: allow } });
    state = openQuestion(state, { title: "Third?", ask: { type: "options", options: allow } });
    const [m, q1, q2, q3] = state.items.map((item) => item.id);
    const cache = createThreadCache();
    const before = draw(state, { cache });
    state = settleQuestion(state, q1, "answered", { type: "option", optionId: "yes" });
    const after = draw(state, { cache });
    expect(redrawn(before, after)).toEqual([q1, q2]);
    expect(rowOf(after, m)).toBe(rowOf(before, m));
    expect(rowOf(after, q3)).toBe(rowOf(before, q3));
    expect(primaryButtons(rowOf(after, q2))).toHaveLength(1);
  });

  it("draws a row again when its mistakes or its limits change, and only then", () => {
    const form = (id: string) => question(id, { ask: { type: "form", fields: [nameField] } });
    const long = Array.from({ length: 300 }, (_, i) => `line ${i}`).join("\n");
    const items = [form("q1"), form("q2"), tool("t3", { output: long }), tool("t4", { output: long })];
    const cache = createThreadCache();
    const base = { items, turn: "idle" as const, idPrefix: P, cache };
    const plain = chatThread(base);
    let errors: ChatErrors = { q2: { name: "Enter an answer" } };
    const wrong = chatThread({ ...base, errors });
    expect(redrawn(plain, wrong)).toEqual(["q2"]);
    // a new outer object around the same messages changes nothing
    errors = { ...errors };
    expect(redrawn(wrong, chatThread({ ...base, errors }))).toEqual([]);
    const lifted = chatThread({ ...base, errors, expanded: new Set(["t4"]) });
    expect(redrawn(wrong, lifted)).toEqual(["t4"]);
    expect(redrawn(lifted, chatThread({ ...base, errors, expanded: new Set(["t4"]) }))).toEqual([]);
    expect(redrawn(lifted, chatThread({ ...base, expanded: new Set(["t4"]) }))).toEqual(["q2"]);
  });

  it("keeps every row when only the turn changes, and adds or removes the mark of work", () => {
    const items = [user("m1", "Go"), tool("t2")];
    const cache = createThreadCache();
    const idle = chatThread({ items, turn: "idle", idPrefix: P, cache });
    const running = chatThread({ items, turn: "running", idPrefix: P, cache });
    expect(running).not.toBe(idle);
    expect(shape(running)).toEqual([...shape(idle), "activity"]);
    expect(redrawn(idle, running)).toEqual(["activity"]);
    // the mark itself is one object, so it is never drawn twice
    const again = chatThread({ items: [...items], turn: "running", idPrefix: P, cache });
    expect(rows(again)[3]).toBe(rows(running)[3]);
    const back = chatThread({ items, turn: "idle", idPrefix: P, cache });
    expect(redrawn(idle, back)).toEqual([]);
  });

  it("hands back the very list when no row changed, so a renderer has nothing to compare", () => {
    const items = [user("m1", "Go"), tool("t2"), question("q3")];
    const cache = createThreadCache();
    const first = chatThread({ items, turn: "idle", idPrefix: P, cache, label: "Conversation" });
    expect(chatThread({ items, turn: "idle", idPrefix: P, cache, label: "Conversation" })).toBe(first);
    // a copy of the list, a turn word that shows nothing else, sets that hold nothing for these rows
    const same = chatThread({
      items: [...items],
      turn: "done",
      idPrefix: P,
      cache,
      label: "Conversation",
      expanded: new Set(["m9"]),
      errors: { q9: { name: "Needed" } },
    });
    expect(same).toBe(first);
    // what the list itself reads makes a new list of the same rows
    const named = chatThread({ items, turn: "idle", idPrefix: P, cache, label: "Other" });
    expect(named).not.toBe(first);
    expect(rows(named)).toEqual(rows(first));
    rows(named).forEach((row, i) => expect(row).toBe(rows(first)[i]));
    const styled = chatThread({ items, turn: "idle", idPrefix: P, cache, label: "Other", class: "gap-8" });
    expect(styled).not.toBe(named);
    expect(classes(styled)).toContain("gap-8");
  });

  it("draws text that was arriving again when the turn stops under it, at the top level and inside a tool", () => {
    // only a hand-made state has this: the model settles what was arriving when a turn ends
    const items = [
      user("m1", "Go"),
      tool("t2", { status: "running", reported: "running" }),
      message("m3", "Inside", { parentId: "t2", live: true }),
      thought("th4", { live: true }),
      message("m5", "Arriving", { live: true }),
    ];
    const cache = createThreadCache();
    const running = chatThread({ items, turn: "running", idPrefix: P, cache });
    expect(all(running, attr("data-part", "cursor"))).toHaveLength(3);
    const stopped = chatThread({ items, turn: "idle", idPrefix: P, cache });
    expect(all(stopped, attr("data-part", "cursor"))).toEqual([]);
    expect(redrawn(running, stopped)).toEqual(["t2", "th4", "m5"]);
    expect(toHtml(stopped)).toBe(toHtml(thread(items)));
  });

  it("draws every row again when what all of them read changes: the prefix, the level, the agent's name", () => {
    const items = [message("m1", "# Title"), question("q2")];
    const cache = createThreadCache();
    const base: ChatThreadProps = { items, turn: "idle", idPrefix: "a", cache };
    const first = chatThread(base);
    expect(one(first, attr("data-heading")).node.attrs["aria-level"]).toBe(3);
    const deeper = chatThread({ ...base, level: 4 });
    expect(one(deeper, attr("data-heading")).node.attrs["aria-level"]).toBe(4);
    expect(redrawn(first, deeper)).toEqual(["author", "m1", "q2"]);
    const renamed = chatThread({ ...base, level: 4, agent: { name: "Claude" } });
    expect(text(one(renamed, attr("data-part", "name")).node)).toBe("Claude");
    const moved = chatThread({ ...base, level: 4, agent: { name: "Claude" }, idPrefix: "b" });
    expect(one(moved, (node) => "id" in node.attrs).node.attrs.id).toBe("b-q2-title");
    // back to the first settings: drawn anew, and equal to what they gave before
    expect(toHtml(chatThread(base))).toBe(toHtml(first));
    // only the list's own name or class: the rows stay
    const named = chatThread({ ...base, label: "Conversation", class: "p-4" });
    expect(named.attrs).toMatchObject({ "aria-label": "Conversation" });
    expect(classes(named)).toContain("p-4");
    expect(redrawn(chatThread(base), named)).toEqual([]);
  });

  it("keeps two threads on one page apart, each with its own memory", () => {
    const items = [message("m1", "Hi"), question("q2"), tool("t3", { output: "x" }), question("q4", { toolId: "t3" })];
    const left = createThreadCache();
    const right = createThreadCache();
    const a1 = chatThread({ items, turn: "idle", idPrefix: "left", cache: left });
    const b1 = chatThread({ items, turn: "idle", idPrefix: "right", cache: right });
    const a2 = chatThread({ items, turn: "idle", idPrefix: "left", cache: left });
    const b2 = chatThread({ items, turn: "idle", idPrefix: "right", cache: right });
    expect(a2).toBe(a1);
    expect(b2).toBe(b1);
    expect(a1).not.toBe(b1);
    const idsOf = (view: VNode) => all(view, (node) => "id" in node.attrs).map((found) => String(found.node.attrs.id));
    expect(idsOf(a1)).toEqual(["left-q2-title", "left-q4-title"]);
    expect(idsOf(b1)).toEqual(["right-q2-title", "right-q4-title"]);
    // one memory handed to two threads by mistake costs the saving, never the ids
    const shared = createThreadCache();
    for (let i = 0; i < 3; i++) {
      expect(idsOf(chatThread({ items, turn: "idle", idPrefix: "left", cache: shared }))).toEqual(idsOf(a1));
      expect(idsOf(chatThread({ items, turn: "idle", idPrefix: "right", cache: shared }))).toEqual(idsOf(b1));
    }
  });

  it("without a cache draws everything each time, and the same thing", () => {
    const items = [message("m1", "Hi"), tool("t2")];
    const one_ = thread(items);
    const two = thread(items);
    expect(two).not.toBe(one_);
    expect(rows(two)[1]).not.toBe(rows(one_)[1]);
    expect(toHtml(two)).toBe(toHtml(one_));
    expect(moving(two)).toEqual([]);
  });

  describe("rows that arrive", () => {
    const entering = (view: VNode) =>
      rows(view)
        .filter((row) => classes(row).includes("animate-enter"))
        .map((row) => row.attrs["data-id"] ?? row.attrs["data-item"]);

    it("enter once: not the rows of the first drawing, and a row keeps how it arrived", () => {
      let state = createChatState();
      state = startTurn(state, 1, [{ type: "text", text: "Go" }]);
      state = appendChunk(state, "agent", { type: "text", text: "Here" });
      const cache = createThreadCache();
      const first = draw(state, { cache });
      expect(entering(first)).toEqual([]);
      // a row that was there at the start never enters, however often it is drawn again
      state = appendChunk(state, "agent", { type: "text", text: " it is" });
      expect(entering(draw(state, { cache }))).toEqual([]);

      state = upsertTool(state, { toolCallId: "a", title: "Read a.ts", toolKind: "read", status: "running" });
      const tool_ = state.items[state.items.length - 1].id;
      expect(entering(draw(state, { cache }))).toEqual([tool_]);
      // drawn again while it runs, it is still the same element with the same class: nothing plays twice
      state = upsertTool(state, { toolCallId: "a", status: "done" });
      const later = draw(state, { cache });
      expect(entering(later)).toEqual([tool_]);
      expect(rowOf(later, tool_).key).toBe(tool_);

      // the next exchange: the reader's message, then the agent's name with its first row
      state = endTurn(state, 1, { kind: "stop", reason: "end_turn" });
      state = startTurn(state, 2, [{ type: "text", text: "And now?" }]);
      state = appendChunk(state, "thought", { type: "text", text: "Hm" });
      const ids = state.items.slice(-2).map((item) => item.id);
      expect(entering(draw(state, { cache }))).toEqual([tool_, ids[0], "author", ids[1]]);
      // the mark of work comes and goes between chunks: it never enters
      expect(
        classes(rows(draw({ items: state.items.slice(0, -1), turn: "running" }, { cache })).at(-1)!),
      ).not.toContain("animate-enter");
    });

    it("do not enter while history is replayed, nor after the memory was cleared", () => {
      const cache = createThreadCache();
      const items = [user("m1", "Go")];
      chatThread({ items: [], turn: "idle", idPrefix: P, cache, loading: true });
      const replayed = chatThread({ items, turn: "idle", idPrefix: P, cache, loading: true });
      expect(entering(replayed)).toEqual([]);
      // the replay is over: what it brought is not new
      const live = chatThread({ items: [...items, message("m2", "Hi")], turn: "idle", idPrefix: P, cache });
      expect(entering(live)).toEqual(["author", "m2"]);
      cache.clear();
      const anew = chatThread({
        items: [...items, message("m2", "Hi"), message("m3", "More")],
        turn: "idle",
        idPrefix: P,
        cache,
      });
      expect(entering(anew)).toEqual([]);
      expect(rowOf(anew, "m2")).not.toBe(rowOf(live, "m2"));
    });

    it("do not enter when another transcript is put in place of the one that was drawn", () => {
      // two sessions count their ids from one: the second holds ids the first had, and more
      const one = [user("m1", "Fix the build"), message("m2", "On it.")];
      const other = [user("m1", "Write the notes"), message("m2", "Here."), tool("t3"), message("m4", "Done.")];
      const cache = createThreadCache();
      chatThread({ items: one, turn: "idle", idPrefix: P, cache });
      const arrived = chatThread({ items: [...one, message("m3", "More.")], turn: "idle", idPrefix: P, cache });
      expect(entering(arrived)).toEqual(["m3"]);
      const swapped = chatThread({ items: other, turn: "idle", idPrefix: P, cache });
      expect(entering(swapped)).toEqual([]);
      // nothing of the old transcript is left in it: it is drawn as a thread that never saw the other
      expect(toHtml(swapped)).toBe(toHtml(chatThread({ items: other, turn: "idle", idPrefix: P })));
      // an id that entered in the old one does not enter again as something else
      const again = chatThread({
        items: [user("m1", "A third"), message("m2", "x"), message("m3", "y")],
        turn: "idle",
        idPrefix: P,
        cache,
      });
      expect(entering(again)).toEqual([]);
      // and from there on rows arrive as they always do
      const on = chatThread({
        items: [user("m1", "A third"), message("m2", "x"), message("m3", "y"), tool("t4")],
        turn: "idle",
        idPrefix: P,
        cache,
      });
      expect(entering(on)).toEqual(["t4"]);
    });

    it("a row of the new transcript does not take over how the old row with its id arrived", () => {
      const one = [user("m1", "Fix the build"), message("m2", "On it.")];
      const cache = createThreadCache();
      chatThread({ items: one, turn: "idle", idPrefix: P, cache });
      const arrived = chatThread({ items: [...one, message("m3", "More.")], turn: "idle", idPrefix: P, cache });
      expect(entering(arrived)).toEqual(["m3"]);
      // straight to a session that has an m3 of its own, and a tool where the other had a message
      const other = [user("m1", "Write the notes"), tool("m2"), message("m3", "Here they are.")];
      const swapped = chatThread({ items: other, turn: "idle", idPrefix: P, cache });
      expect(entering(swapped)).toEqual([]);
      expect(toHtml(swapped)).toBe(toHtml(chatThread({ items: other, turn: "idle", idPrefix: P })));
      // drawn again, it still has not arrived
      const again = chatThread({ items: [...other], turn: "idle", idPrefix: P, cache });
      expect(entering(again)).toEqual([]);
    });

    it("do not enter by the screenful: a dozen rows at once arrive, more are a transcript being put in place", () => {
      const many = (n: number) => Array.from({ length: n }, (_, i) => message(`m${i + 2}`, `Row ${i}`));
      const first = [user("m1", "Go")];
      const few = createThreadCache();
      chatThread({ items: first, turn: "idle", idPrefix: P, cache: few });
      const twelve = chatThread({ items: [...first, ...many(12)], turn: "idle", idPrefix: P, cache: few });
      expect(entering(twelve)).toHaveLength(13); // the agent's name and its twelve rows
      const lot = createThreadCache();
      chatThread({ items: first, turn: "idle", idPrefix: P, cache: lot });
      expect(entering(chatThread({ items: [...first, ...many(13)], turn: "idle", idPrefix: P, cache: lot }))).toEqual(
        [],
      );
      // a stored transcript put into an empty chat
      const empty = createThreadCache();
      chatThread({ items: [], turn: "idle", idPrefix: P, cache: empty });
      const restored = chatThread({ items: [...first, ...many(40)], turn: "idle", idPrefix: P, cache: empty });
      expect(entering(restored)).toEqual([]);
      // the first message of an empty chat still enters
      const one = createThreadCache();
      chatThread({ items: [], turn: "idle", idPrefix: P, cache: one });
      expect(entering(chatThread({ items: first, turn: "running", idPrefix: P, cache: one }))).toEqual(["m1"]);
    });

    it("forgets a row whose item is gone: brought back, it is a new row", () => {
      const cache = createThreadCache();
      const kept = user("m1", "Go");
      const gone = message("m2", "Hi");
      const first = chatThread({ items: [kept, gone], turn: "idle", idPrefix: P, cache });
      chatThread({ items: [kept], turn: "idle", idPrefix: P, cache });
      const back = chatThread({ items: [kept, gone], turn: "idle", idPrefix: P, cache });
      expect(rowOf(back, "m1")).toBe(rowOf(first, "m1"));
      expect(rowOf(back, "m2")).not.toBe(rowOf(first, "m2"));
      expect(entering(back)).toEqual(["author", "m2"]);
    });
  });
});

describe("chatContinues", () => {
  let state = startTurn(createChatState(), 1, [{ type: "text", text: "Fix the build" }]);
  state = appendChunk(state, "thought", { type: "text", text: "Hm." }, { messageId: "a" });
  state = appendChunk(state, "agent", { type: "text", text: "Looking" }, { messageId: "a" });
  state = upsertTool(state, { toolCallId: "c1", title: "Run npm test", toolKind: "execute", status: "running" });
  state = openQuestion(state, { title: "Allow npm test?", ask: { type: "options", options: allow } });
  const questionId = state.items[state.items.length - 1].id;
  const base = state;

  it.each<[string, (from: ChatState) => ChatState]>([
    ["nothing", (from) => from],
    ["a chunk of text", (from) => appendChunk(from, "agent", { type: "text", text: " at it." }, { messageId: "a" })],
    ["a thought going on", (from) => appendChunk(from, "thought", { type: "text", text: " So." }, { messageId: "a" })],
    ["a new message", (from) => appendChunk(from, "agent", { type: "text", text: "Next." }, { messageId: "b" })],
    [
      "a tool reporting",
      (from) => upsertTool(from, { toolCallId: "c1", status: "failed", title: "Run npm test -- x" }),
    ],
    [
      "a question answered",
      (from) => settleQuestion(from, questionId, "answered", { type: "option", optionId: "yes" }),
    ],
    ["the turn ending", (from) => endTurn(from, 1, { kind: "stop", reason: "end_turn" })],
    ["the turn refused", (from) => endTurn(from, 1, { kind: "stop", reason: "refusal" })],
    [
      "the turn stopped, and the next begun",
      (from) =>
        startTurn(endTurn(from, 1, { kind: "stop", reason: "cancelled" }), 2, [{ type: "text", text: "Again" }]),
    ],
  ])("is true for %s", (_name, step) => {
    const next = step(base);
    expect(chatContinues(base.items, next.items)).toBe(true);
    // and with every object made anew, as a state that went through JSON would be
    expect(chatContinues(base.items, JSON.parse(JSON.stringify(next.items)) as ChatItem[])).toBe(true);
  });

  it("is true from an empty transcript to anything", () => {
    expect(chatContinues([], base.items)).toBe(true);
    expect(chatContinues([], [])).toBe(true);
  });

  const edit = (index: number, change: Partial<ChatItem>): ChatItem[] =>
    base.items.map((item, i) => (i === index ? ({ ...item, ...change } as ChatItem) : item));
  it.each<[string, ChatItem[]]>([
    ["a shorter one", base.items.slice(0, -1)],
    ["an empty one", []],
    ["one whose first prompt is another", edit(0, { parts: [{ type: "text", text: "Write the notes" }] })],
    ["one where the reader's words were cut", edit(0, { parts: [{ type: "text", text: "Fix" }] })],
    ["one where a message is from the other side", edit(2, { from: "user" })],
    ["one with another tool call under the same id", edit(3, { toolCallId: "other" })],
    ["one with another question under the same id", edit(4, { title: "Allow rm -rf?" })],
    ["one with another kind of thing under the same id", edit(1, { kind: "notice", status: "idle", title: "Hm." })],
    ["one whose ids differ", base.items.map((item) => ({ ...item, id: `x${item.id}` }))],
    ["one in another order", [base.items[1], base.items[0], ...base.items.slice(2)]],
    ["one with a hole where an item was", [null as unknown as ChatItem, ...base.items.slice(1)]],
  ])("is false for %s", (_name, next) => {
    expect(chatContinues(base.items, next)).toBe(false);
  });

  it("tells two notices apart by what they say, and lets the agent's own text change", () => {
    const noticed = [...base.items, notice("n9", { title: "Stopped" })];
    expect(chatContinues(noticed, [...base.items, notice("n9", { title: "Stopped" })])).toBe(true);
    expect(chatContinues(noticed, [...base.items, notice("n9", { title: "Connection lost" })])).toBe(false);
    // an app may rewrite what the agent said (its own backend, a correction): that is still the same transcript
    expect(chatContinues(base.items, edit(2, { parts: [{ type: "text", text: "Rewritten" }] }))).toBe(true);
    expect(chatContinues(base.items, edit(1, { text: "Other" }))).toBe(true);
    // a reader's message that opens with a picture has no words to compare
    const picture = [user("m1", "", { parts: [{ type: "image", src: "data:image/png;base64,AAAA" }] })];
    expect(chatContinues(picture, [{ ...picture[0] }])).toBe(true);
  });

  it("lives with anything", () => {
    for (const junk of [null, undefined, 5, "x", {}])
      expect(chatContinues(junk as unknown as ChatItem[], junk as unknown as ChatItem[])).toBe(false);
    const odd = [{ kind: "message", id: "m1", from: "user" } as ChatItem];
    expect(chatContinues(odd, [{ ...odd[0] }])).toBe(true);
  });
});

describe("the mistakes a thread holds", () => {
  it("replaces one question's messages, and leaves the question out when there are none", () => {
    const start: ChatErrors = { q1: { a: "Enter an answer" } };
    const more = withErrors(start, "q2", { b: "Choose one" });
    expect(more).toEqual({ q1: { a: "Enter an answer" }, q2: { b: "Choose one" } });
    expect(more.q1).toBe(start.q1);
    expect(start).toEqual({ q1: { a: "Enter an answer" } });
    expect(withErrors(more, "q1", {})).toEqual({ q2: { b: "Choose one" } });
    expect(withErrors({}, "__proto__", { a: "x" })).toEqual(JSON.parse('{"__proto__":{"a":"x"}}'));
  });

  it("drops the message of the field the reader changed, and nothing else", () => {
    const start: ChatErrors = { q1: { a: "Enter an answer", b: "Choose one" }, q2: { a: "Enter a number" } };
    const next = withoutError(start, "q1", "a");
    expect(next).toEqual({ q1: { b: "Choose one" }, q2: { a: "Enter a number" } });
    expect(next.q2).toBe(start.q2);
    expect(withoutError(next, "q1", "b")).toEqual({ q2: { a: "Enter a number" } });
    // nothing to drop: the same object, so nothing is drawn again
    expect(withoutError(start, "q1", "zzz")).toBe(start);
    expect(withoutError(start, "q9", "a")).toBe(start);
    expect(withoutError(start, "toString", "a")).toBe(start);
  });

  it("keeps the mistakes of open questions only", () => {
    const items = [question("q1"), question("q2", { status: "idle", outcome: "withdrawn" }), message("m3", "Hi")];
    const start: ChatErrors = { q1: { a: "x" }, q2: { a: "y" }, q7: { a: "z" } };
    const kept = openErrors(start, items);
    expect(kept).toEqual({ q1: { a: "x" } });
    expect(kept.q1).toBe(start.q1);
    expect(openErrors(kept, items)).toBe(kept);
    const none: ChatErrors = {};
    expect(openErrors(none, items)).toBe(none);
  });
});

describe("questionErrors", () => {
  it("finds one question's messages, and nothing under a name every object has", () => {
    const errors: ChatErrors = { q1: { a: "Enter an answer" } };
    expect(questionErrors(errors, "q1")).toBe(errors.q1);
    expect(questionErrors(errors, "q2")).toBeUndefined();
    expect(questionErrors(errors, "toString")).toBeUndefined();
    expect(questionErrors(errors, "__proto__")).toBeUndefined();
    expect(questionErrors(undefined, "q1")).toBeUndefined();
  });
});

describe("threadHeld", () => {
  it("starts with nothing held", () => {
    const items = [message("m1", "Hi")];
    const held = threadHeld(undefined, items);
    expect(held).toEqual({ items, errors: {}, expanded: new Set(), epoch: 0 });
    expect(held.items).toBe(items);
  });

  it("is the same object for the same items, so asking again draws nothing", () => {
    const items = [message("m1", "Hi")];
    const held = threadHeld(undefined, items);
    expect(threadHeld(held, items)).toBe(held);
  });

  it("keeps what the reader did while the transcript continues, and lets go of ended questions' mistakes", () => {
    const first = [message("m1", "Hi"), question("q2"), question("q3")];
    const start = {
      ...threadHeld(undefined, first),
      errors: { q2: { a: "Enter an answer" }, q3: { a: "Choose one" } },
      expanded: new Set(["m1"]),
    };
    // a longer transcript: the same epoch, the same set, the same mistakes
    const longer = [...first, message("m4", "More")];
    const next = threadHeld(start, longer);
    expect(next.items).toBe(longer);
    expect(next.epoch).toBe(0);
    expect(next.expanded).toBe(start.expanded);
    expect(next.errors).toBe(start.errors);
    // one question answered: its mistakes go, the other's stay
    const answered = [first[0], question("q2", { status: "done", outcome: "answered" }), first[2], longer[3]];
    const after = threadHeld(next, answered);
    expect(after.epoch).toBe(0);
    expect(after.errors).toEqual({ q3: { a: "Choose one" } });
    expect(after.errors.q3).toBe(start.errors.q3);
    expect(after.expanded).toBe(start.expanded);
    // nothing was changed in place
    expect(start.errors).toEqual({ q2: { a: "Enter an answer" }, q3: { a: "Choose one" } });
  });

  it("starts over, one epoch on, when another transcript stands in its place", () => {
    const first = [message("m1", "Hi"), question("q2")];
    const start = { ...threadHeld(undefined, first), errors: { q2: { a: "x" } }, expanded: new Set(["m1"]) };
    // the same ids, another session: nothing may be carried over
    const other = [message("x1", "Hello"), question("q2")];
    expect(chatContinues(first, other)).toBe(false);
    const next = threadHeld(start, other);
    expect(next).toEqual({ items: other, errors: {}, expanded: new Set(), epoch: 1 });
    // and again: every transcript has its own number
    expect(threadHeld(next, [message("y1", "Third")]).epoch).toBe(2);
  });

  it("takes what the reader did: mistakes reported, a field changed, a limit lifted", () => {
    const items = [message("m1", "Hi"), question("q2"), question("q3")];
    const start = threadHeld(undefined, items);
    const wrong = heldInvalid(start, "q2", { a: "Enter an answer", b: "Choose one" });
    expect(wrong).toEqual({ ...start, errors: { q2: { a: "Enter an answer", b: "Choose one" } } });
    expect(start.errors).toEqual({});
    // a second try replaces the first; one without mistakes leaves the question out
    expect(heldInvalid(wrong, "q2", { b: "Choose one" }).errors).toEqual({ q2: { b: "Choose one" } });
    expect(heldInvalid(wrong, "q2", {}).errors).toEqual({});
    const edited = heldEdited(wrong, "q2", "a");
    expect(edited.errors).toEqual({ q2: { b: "Choose one" } });
    expect(edited.items).toBe(items);
    // a field that had no message: the same object, so nothing is drawn again for a keystroke
    expect(heldEdited(edited, "q2", "a")).toBe(edited);
    expect(heldEdited(edited, "q3", "a")).toBe(edited);
    expect(heldEdited(start, "q2", "a")).toBe(start);
    const lifted = heldExpanded(edited, "m1");
    expect([...lifted.expanded]).toEqual(["m1"]);
    expect(lifted.errors).toBe(edited.errors);
    expect(edited.expanded.size).toBe(0);
    expect(heldExpanded(lifted, "m1")).toBe(lifted);
    expect([...heldExpanded(lifted, "t9").expanded]).toEqual(["m1", "t9"]);
    // all of it stays while the transcript continues
    expect(threadHeld(lifted, [...items, message("m4", "More")])).toMatchObject({
      errors: lifted.errors,
      expanded: lifted.expanded,
      epoch: 0,
    });
  });

  it("lives with items that are not a list", () => {
    const start = threadHeld(undefined, [message("m1", "Hi")]);
    expect(() => threadHeld(start, undefined as unknown as ChatItem[])).not.toThrow();
    expect(() => threadHeld(undefined, null as unknown as ChatItem[])).not.toThrow();
  });
});

describe("questionHeld", () => {
  it("starts with nothing held, and is the same object for the same question", () => {
    const asked = question("q1");
    const held = questionHeld(undefined, asked);
    expect(held).toEqual({ items: [asked], errors: {}, expanded: new Set(), epoch: 0 });
    expect(questionHeld(held, asked)).toBe(held);
  });

  it("gives back what was held for the same question handed in as a new object", () => {
    const asked = question("q1");
    const start = questionHeld(undefined, asked);
    // a parent that makes the object anew every time it draws must not make the card draw again for ever
    expect(questionHeld(start, { ...asked })).toBe(start);
    const wrong = heldInvalid(start, "q1", { a: "Enter an answer" });
    expect(questionHeld(wrong, { ...asked })).toBe(wrong);
    expect(questionErrors(questionHeld(wrong, { ...asked }).errors, "q1")).toEqual({ a: "Enter an answer" });
    expect(heldEdited(wrong, "q1", "a").errors).toEqual({});
  });

  it("lets go of the mistakes when the question ends, in the same epoch", () => {
    const asked = question("q1");
    const wrong = heldInvalid(questionHeld(undefined, asked), "q1", { a: "Enter an answer" });
    const ended = question("q1", { status: "done", outcome: "answered" });
    const after = questionHeld(wrong, ended);
    expect(after.errors).toEqual({});
    expect(after.epoch).toBe(0);
    expect(after.items).toEqual([ended]);
    // and without mistakes there is nothing to let go of
    const clean = questionHeld(undefined, asked);
    expect(questionHeld(clean, ended)).toBe(clean);
  });

  it("starts over, one epoch on, when another question stands in its place", () => {
    const asked = question("q1", { title: "Name the branch" });
    const wrong = heldInvalid(questionHeld(undefined, asked), "q1", { a: "Enter an answer" });
    // the same id, as the first question of another session has
    const other = question("q1", { title: "Name the tag" });
    const next = questionHeld(wrong, other);
    expect(next).toEqual({ items: [other], errors: {}, expanded: new Set(), epoch: 1 });
    // another id
    expect(questionHeld(next, question("q2", { title: "Name the tag" })).epoch).toBe(2);
    // and what was held is not changed in place
    expect(wrong.errors).toEqual({ q1: { a: "Enter an answer" } });
    expect(wrong.epoch).toBe(0);
  });

  it("lives with a question that is not one", () => {
    const start = questionHeld(undefined, question("q1"));
    expect(() => questionHeld(start, undefined as unknown as ChatQuestion)).not.toThrow();
    expect(() => questionHeld(undefined, null as unknown as ChatQuestion)).not.toThrow();
    const none = questionHeld(undefined, undefined as unknown as ChatQuestion);
    expect(questionHeld(none, undefined as unknown as ChatQuestion)).toBe(none);
  });
});

/* ── the controller ── */

type Renderer = "react" | "svelte";

describe("attachChat", () => {
  let errorSpy: MockInstance, warnSpy: MockInstance;
  const cleanups: (() => void)[] = [];

  beforeEach(() => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    vi.useFakeTimers();
    errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
  });
  afterEach(() => {
    while (cleanups.length) cleanups.pop()!();
    // nothing a renderer or a controller did was worth a complaint
    expect(errorSpy.mock.calls).toEqual([]);
    expect(warnSpy.mock.calls).toEqual([]);
    document.body.replaceChildren();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  const wait = (ms = ANSWER_GUARD_MS) => vi.advanceTimersByTime(ms);
  const frames = (n = 2) => {
    for (let i = 0; i < n; i++) vi.advanceTimersByTime(16);
  };
  /** Lets what observers have seen reach them. */
  const settle = async () => {
    await Promise.resolve();
    await Promise.resolve();
  };

  /** A page that draws a thread the way a shell does: through a renderer, with a cache, again on every change. */
  function page(renderer: Renderer, first: ChatState, more: Partial<ChatHandlers> = {}, remember = true) {
    const host = document.createElement("div");
    const composer = document.createElement("textarea");
    document.body.append(host, composer);
    // without a memory every drawing is made of new VNodes, and the renderer has to find each element again
    const cache = remember ? createThreadCache() : undefined;
    let state = first;
    let errors: ChatErrors = {};
    let expanded: ReadonlySet<string> = new Set();
    const view = () =>
      chatThread({ items: state.items, turn: state.turn, idPrefix: P, errors, expanded, cache, label: "Conversation" });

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
    const list = host.querySelector<HTMLElement>("ol[data-chat]")!;

    const answers: [string, ChatAnswer][] = [];
    const handlers: ChatHandlers = {
      items: () => state.items,
      onAnswer: (id, answer) => {
        answers.push([id, answer]);
        const question = state.items.find((item) => item.id === id) as ChatQuestion;
        const outcome = answer.type === "option" || answer.type === "form" ? "answered" : "cancelled";
        set(settleQuestion(state, question.id, outcome, answer));
      },
      onInvalid: (id, messages) => {
        errors = withErrors(errors, id, messages);
        redraw();
      },
      onEdit: (id, key) => {
        errors = withoutError(errors, id, key);
        redraw();
      },
      onExpand: (id) => {
        expanded = new Set([...expanded, id]);
        redraw();
      },
      composer: () => composer,
      ...more,
    };
    function set(next: ChatState) {
      state = next;
      errors = openErrors(errors, state.items);
      redraw();
    }
    const off = attachChat(list, handlers);
    cleanups.push(off);
    const button = (name: string, within: ParentNode = list) =>
      [...within.querySelectorAll<HTMLElement>("button")].find((el) => el.textContent?.trim() === name)!;
    return {
      host,
      list,
      composer,
      answers,
      handlers,
      off,
      set,
      redraw,
      button,
      get state() {
        return state;
      },
      card: (id: string) => questionCard(list, id)!,
    };
  }

  const ask = (state: ChatState, title: string, more: Partial<Parameters<typeof openQuestion>[1]> = {}) =>
    openQuestion(state, { title, ask: { type: "options", options: allow }, ...more });
  const lastId = (state: ChatState) => state.items[state.items.length - 1].id;
  /** A running turn with `n` open questions; `ids` are theirs, oldest first. */
  function asking(n: number) {
    let state = startTurn(createChatState(), 1, [{ type: "text", text: "Go" }]);
    const ids: string[] = [];
    for (let i = 0; i < n; i++) {
      state = ask(state, `Allow step ${i + 1}?`);
      ids.push(lastId(state));
    }
    return { state, ids };
  }

  describe("answers", () => {
    it("reports an option once, with the question it belongs to", () => {
      const { state, ids } = asking(2);
      const at = page("react", state);
      wait();
      at.button("Reject", at.card(ids[1])).click();
      expect(at.answers).toEqual([[ids[1], { type: "option", optionId: "no" }]]);
      // the card it was drawn in is gone; the other still asks
      expect(at.card(ids[1]).dataset.status).toBe("done");
      expect(at.card(ids[0]).dataset.status).toBe("blocked");
    });

    it("drops a press that follows an answer too closely, then takes the next one", () => {
      const { state, ids } = asking(2);
      const at = page("react", state);
      wait();
      at.button("Allow", at.card(ids[0])).click();
      at.button("Allow", at.card(ids[1])).click();
      expect(at.answers).toHaveLength(1);
      wait();
      at.button("Allow", at.card(ids[1])).click();
      expect(at.answers.map(([id]) => id)).toEqual(ids);
    });

    it("reads a form against the question as it is now, and reports its mistakes and its values", async () => {
      let state = startTurn(createChatState(), 1, []);
      state = openQuestion(state, { title: "Name the branch", ask: { type: "form", fields: [nameField] } });
      const id = lastId(state);
      const invalid = vi.fn();
      const at = page("react", state);
      const base = at.handlers.onInvalid!;
      at.handlers.onInvalid = (question, messages) => {
        invalid(question, messages);
        base(question, messages);
      };
      wait();
      const form = at.card(id).querySelector("form")!;
      form.requestSubmit();
      expect(at.answers).toEqual([]);
      expect(invalid).toHaveBeenCalledTimes(1);
      expect(invalid.mock.calls[0][0]).toBe(id);
      expect(Object.keys(invalid.mock.calls[0][1])).toEqual(["name"]);
      frames();
      // the message is drawn under the field, and the field has the focus
      const input = at.card(id).querySelector<HTMLInputElement>("input")!;
      expect(document.activeElement).toBe(input);
      expect(input.getAttribute("aria-invalid")).toBe("true");
      const described = input.getAttribute("aria-describedby")!.split(" ");
      expect(
        described.some((ref) => /required|enter|fill|needed/i.test(document.getElementById(ref)?.textContent ?? "")),
      ).toBe(true);

      // typing in the field takes its message away
      input.value = "fix/login";
      input.dispatchEvent(new Event("input", { bubbles: true }));
      expect(at.card(id).querySelector("input")!.getAttribute("aria-invalid")).not.toBe("true");
      expect(document.activeElement).toBe(input);
      wait();
      form.requestSubmit();
      expect(at.answers).toEqual([[id, { type: "form", values: { name: "fix/login" } }]]);
      await settle();
    });

    it("reports which field changed, and nothing for a control outside a question's form", () => {
      let state = startTurn(createChatState(), 1, []);
      state = openQuestion(state, { title: "Name the branch", ask: { type: "form", fields: [nameField] } });
      const id = lastId(state);
      const onEdit = vi.fn();
      const at = page("react", state, { onEdit });
      const input = at.card(id).querySelector<HTMLInputElement>("input")!;
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.dispatchEvent(new Event("change", { bubbles: true }));
      expect(onEdit.mock.calls).toEqual([
        [id, "name"],
        [id, "name"],
      ]);
      const stray = document.createElement("input");
      at.list.querySelector("li")!.append(stray);
      stray.dispatchEvent(new Event("input", { bubbles: true }));
      expect(onEdit).toHaveBeenCalledTimes(2);
      stray.remove();
    });
  });

  describe("links", () => {
    const linked = () => {
      let state = startTurn(createChatState(), 1, []);
      state = appendChunk(
        state,
        "agent",
        { type: "text", text: "See [the docs](https://example.com/docs?a=1#top) and [below](#below)." },
        { messageId: "m" },
      );
      return state;
    };
    const press = (el: Element, init: MouseEventInit = {}) => {
      const event = new MouseEvent("click", { bubbles: true, cancelable: true, button: 0, ...init });
      el.dispatchEvent(event);
      return event;
    };

    it("hands a pressed link to onOpen instead of following it", () => {
      const onOpen = vi.fn();
      const at = page("react", linked(), { onOpen });
      const [docs, below] = at.list.querySelectorAll("a");
      expect(press(docs).defaultPrevented).toBe(true);
      expect(onOpen.mock.calls).toEqual([["https://example.com/docs?a=1#top"]]);
      // a link inside the page, and a press that is not the main button, stay the browser's
      expect(press(below).defaultPrevented).toBe(false);
      expect(press(docs, { button: 1 }).defaultPrevented).toBe(false);
      expect(onOpen).toHaveBeenCalledTimes(1);
      // a press something nearer has already dealt with is not opened a second time
      docs.addEventListener("click", (e) => e.preventDefault(), { once: true });
      expect(press(docs).defaultPrevented).toBe(true);
      expect(onOpen).toHaveBeenCalledTimes(1);
    });

    it("leaves links to the browser when there is no onOpen, and reads the handler when the press comes", () => {
      const at = page("react", linked());
      const docs = at.list.querySelector("a")!;
      // jsdom does not navigate: the press is simply not cancelled
      docs.addEventListener("click", (e) => e.preventDefault(), { once: true });
      expect(press(docs).defaultPrevented).toBe(true);
      const plain = press(docs);
      // (jsdom reports "not implemented: navigation" through its own console, not ours)
      expect(plain.defaultPrevented).toBe(false);
      const onOpen = vi.fn();
      at.handlers.onOpen = onOpen;
      expect(press(docs).defaultPrevented).toBe(true);
      expect(onOpen).toHaveBeenCalledTimes(1);
    });

    it("lives with an onOpen that throws or rejects", async () => {
      const onOpen = vi
        .fn()
        .mockImplementationOnce(() => {
          throw new Error("no window");
        })
        .mockImplementationOnce(() => Promise.reject(new Error("blocked")));
      const at = page("react", linked(), { onOpen });
      const docs = at.list.querySelector("a")!;
      expect(() => press(docs)).not.toThrow();
      expect(press(docs).defaultPrevented).toBe(true);
      await settle();
      expect(onOpen).toHaveBeenCalledTimes(2);
    });

    it("opens a question's page through onOpen and answers once it has opened", async () => {
      let state = startTurn(createChatState(), 1, []);
      state = openQuestion(state, {
        title: "Sign in",
        ask: { type: "url", url: "https://example.com/login", host: "example.com" },
      });
      const id = lastId(state);
      const onOpen = vi.fn(() => Promise.resolve());
      const at = page("react", state, {
        onOpen,
        onAnswer: (question, answer) => at.answers.push([question, answer]),
      });
      wait();
      at.card(id).querySelector<HTMLElement>("[data-answer-action=accept]")!.click();
      expect(onOpen.mock.calls).toEqual([["https://example.com/login"]]);
      expect(at.answers).toEqual([]);
      await settle();
      expect(at.answers).toEqual([[id, { type: "accept" }]]);
    });
  });

  describe("copy", () => {
    const fenced = () => {
      let state = startTurn(createChatState(), 1, []);
      state = upsertTool(state, {
        toolCallId: "c1",
        title: "Run the tests",
        toolKind: "execute",
        status: "done",
        output: "npm test\n",
      });
      return endTurn(state, 1, { kind: "stop", reason: "end_turn" });
    };

    it("copies to the page's clipboard when the app has no way of its own", async () => {
      const writeText = vi.fn(() => Promise.resolve());
      vi.stubGlobal("navigator", { clipboard: { writeText } });
      const at = page("react", fenced());
      const copy = at.list.querySelector<HTMLElement>("[data-copy]")!;
      const name = copy.getAttribute("aria-label");
      copy.click();
      expect(writeText.mock.calls).toEqual([["npm test\n"]]);
      await settle();
      expect(copy.hasAttribute("data-copied")).toBe(true);
      expect(copy.getAttribute("aria-label")).toBe("Copied");
      vi.advanceTimersByTime(1500);
      expect(copy.hasAttribute("data-copied")).toBe(false);
      expect(copy.getAttribute("aria-label")).toBe(name);
    });

    it("hands the text to onCopy instead, and marks the button only when that worked", async () => {
      const writeText = vi.fn(() => Promise.resolve());
      vi.stubGlobal("navigator", { clipboard: { writeText } });
      const onCopy = vi.fn<(text: string) => void | Promise<void>>(() => Promise.resolve());
      const at = page("react", fenced(), { onCopy });
      const copy = at.list.querySelector<HTMLElement>("[data-copy]")!;
      const name = copy.getAttribute("aria-label");
      copy.click();
      expect(onCopy.mock.calls).toEqual([["npm test\n"]]);
      expect(writeText).not.toHaveBeenCalled();
      await settle();
      expect(copy.hasAttribute("data-copied")).toBe(true);
      expect(copy.getAttribute("aria-label")).toBe("Copied");
      // pressed again while it says so: the clock starts over and the name it goes back to is the first one
      vi.advanceTimersByTime(1000);
      copy.click();
      await settle();
      vi.advanceTimersByTime(1000);
      expect(copy.getAttribute("aria-label")).toBe("Copied");
      vi.advanceTimersByTime(500);
      expect(copy.hasAttribute("data-copied")).toBe(false);
      expect(copy.getAttribute("aria-label")).toBe(name);

      onCopy.mockImplementationOnce(() => Promise.reject(new Error("refused")));
      copy.click();
      await settle();
      expect(copy.hasAttribute("data-copied")).toBe(false);
      onCopy.mockImplementationOnce(() => {
        throw new Error("refused");
      });
      expect(() => copy.click()).not.toThrow();
      await settle();
      expect(copy.hasAttribute("data-copied")).toBe(false);
      expect(writeText).not.toHaveBeenCalled();
    });

    it("lets the press go on to whoever else listens, and a controller further out does not copy it again", async () => {
      const writeText = vi.fn(() => Promise.resolve());
      vi.stubGlobal("navigator", { clipboard: { writeText } });
      const onCopy = vi.fn();
      const at = page("react", fenced(), { onCopy });
      // a page-wide controller around the chat, and a listener of the app's own
      cleanups.push(attachCopy(document.body));
      const heard = vi.fn();
      at.host.addEventListener("click", heard);
      at.list.querySelector<HTMLElement>("[data-copy]")!.click();
      await settle();
      expect(onCopy.mock.calls).toEqual([["npm test\n"]]);
      expect(writeText).not.toHaveBeenCalled();
      expect(heard).toHaveBeenCalledTimes(1);
    });

    it("puts the button back as it was when it is taken off while the button says Copied", async () => {
      const at = page("react", fenced(), { onCopy: () => {} });
      const copy = at.list.querySelector<HTMLElement>("[data-copy]")!;
      const name = copy.getAttribute("aria-label");
      copy.click();
      await settle();
      expect(copy.getAttribute("aria-label")).toBe("Copied");
      at.off();
      expect(copy.hasAttribute("data-copied")).toBe(false);
      expect(copy.getAttribute("aria-label")).toBe(name);
      expect(vi.getTimerCount()).toBe(0);
    });
  });

  describe("show all", () => {
    const long = () => {
      let state = startTurn(createChatState(), 1, []);
      state = upsertTool(state, {
        toolCallId: "c1",
        title: "Run the tests",
        toolKind: "execute",
        status: "done",
        output: Array.from({ length: 400 }, (_, i) => `line ${i}`).join("\n"),
      });
      return endTurn(state, 1, { kind: "stop", reason: "end_turn" });
    };

    it("reports the item, and puts focus back on the row when the button goes away under it", () => {
      const onExpand = vi.fn();
      const at = page("react", long());
      const base = at.handlers.onExpand!;
      at.handlers.onExpand = (id) => {
        onExpand(id);
        base(id);
      };
      const id = lastId(at.state);
      const details = at.list.querySelector("details")!;
      details.open = true;
      const more = at.list.querySelector<HTMLElement>("[data-expand]")!;
      expect(more.getAttribute("data-expand")).toBe(id);
      more.focus();
      more.click();
      expect(onExpand.mock.calls).toEqual([[id]]);
      expect(at.list.querySelector("[data-expand]")).toBeNull();
      expect(document.activeElement).toBe(document.body);
      frames();
      expect(document.activeElement).toBe(details.querySelector("summary"));
    });

    it("leaves focus alone when the button was pressed with a pointer and focus is elsewhere", () => {
      const at = page("react", long());
      at.list.querySelector("details")!.open = true;
      at.composer.focus();
      at.list.querySelector<HTMLElement>("[data-expand]")!.click();
      frames();
      expect(document.activeElement).toBe(at.composer);
    });

    it("does not fetch back a reader who went somewhere else before the row was drawn again", () => {
      const at = page("react", long());
      at.list.querySelector("details")!.open = true;
      const more = at.list.querySelector<HTMLElement>("[data-expand]")!;
      more.focus();
      more.click();
      expect(more.isConnected).toBe(false);
      at.composer.focus();
      frames();
      expect(document.activeElement).toBe(at.composer);
    });
  });

  describe("focus", () => {
    it("goes to the next open question after the reader answers one from inside it", () => {
      const { state, ids } = asking(3);
      const at = page("react", state);
      wait();
      const allowed = at.button("Allow", at.card(ids[1]));
      allowed.focus();
      allowed.click();
      // the button is gone with the answer: for a moment nothing has the focus
      expect(document.activeElement).toBe(document.body);
      frames();
      expect(document.activeElement).toBe(questionControl(at.card(ids[0])));
      expect(at.card(ids[0]).contains(document.activeElement)).toBe(true);
    });

    it("goes to the composer after the last question is answered, and to the line it left where a finger answers", () => {
      const first = asking(1);
      const at = page("react", first.state);
      wait();
      const allowed = at.button("Allow", at.card(first.ids[0]));
      allowed.focus();
      allowed.click();
      frames();
      expect(document.activeElement).toBe(at.composer);

      // a finger: the composer would raise the keyboard over the answer
      vi.stubGlobal("matchMedia", (query: string) => ({ matches: query.includes("coarse") }));
      at.composer.blur();
      const next = ask(at.state, "Allow one more?");
      at.set(next);
      wait();
      const id = lastId(next);
      const again = at.button("Allow", at.card(id));
      again.focus();
      again.click();
      frames();
      const line = at.card(id).querySelector<HTMLElement>("[data-part=outcome]")!;
      expect(document.activeElement).toBe(line);
      expect(line.getAttribute("tabindex")).toBe("-1");
    });

    it.each<Renderer>(["react", "svelte"])(
      "under a finger, does not put focus in a field of the next question (%s)",
      async (renderer) => {
        vi.stubGlobal("matchMedia", (query: string) => ({ matches: query.includes("coarse") }));
        let state = startTurn(createChatState(), 1, []);
        state = ask(state, "Allow the first?");
        const first = lastId(state);
        state = ask(state, "Allow the second?");
        const second = lastId(state);
        state = openQuestion(state, { title: "Name the branch", ask: { type: "form", fields: [nameField] } });
        const form = lastId(state);
        const at = page(renderer, state);
        wait();
        // the next question is a stack of buttons: focus goes on to it, as with a keyboard
        const allowed = at.button("Allow", at.card(first));
        allowed.focus();
        allowed.click();
        frames();
        await settle();
        expect(document.activeElement).toBe(questionControl(at.card(second)));
        wait();
        // the next one opens with a text field: focus there would raise the keyboard over it
        (document.activeElement as HTMLElement).click();
        frames();
        await settle();
        expect(at.answers.map(([id]) => id)).toEqual([first, second]);
        expect(at.card(form).contains(document.activeElement)).toBe(false);
        expect(document.activeElement).toBe(at.card(second).querySelector("[data-part=outcome]"));
      },
    );

    it.each<Renderer>(["react", "svelte"])(
      "with a keyboard, goes on into the field of the next question, then to the composer (%s)",
      async (renderer) => {
        let state = startTurn(createChatState(), 1, []);
        state = ask(state, "Allow the first?");
        const first = lastId(state);
        state = openQuestion(state, { title: "Name the branch", ask: { type: "form", fields: [nameField] } });
        const form = lastId(state);
        const at = page(renderer, state);
        wait();
        const allowed = at.button("Allow", at.card(first));
        allowed.focus();
        allowed.click();
        frames();
        await settle();
        const input = at.card(form).querySelector<HTMLInputElement>("input")!;
        expect(document.activeElement).toBe(input);
        wait();
        input.value = "fix/it";
        at.card(form).querySelector<HTMLFormElement>("form")!.requestSubmit();
        frames();
        await settle();
        expect(at.answers[1]).toEqual([form, { type: "form", values: { name: "fix/it" } }]);
        expect(document.activeElement).toBe(at.composer);
      },
    );

    it("goes to the line the question left when there is no composer", () => {
      const { state, ids } = asking(1);
      const at = page("react", state, { composer: undefined });
      wait();
      const allowed = at.button("Allow", at.card(ids[0]));
      allowed.focus();
      allowed.click();
      frames();
      expect(document.activeElement).toBe(at.card(ids[0]).querySelector("[data-part=outcome]"));
    });

    it("goes to the line a withdrawn question left, when the reader was typing in it", async () => {
      let state = startTurn(createChatState(), 1, []);
      state = openQuestion(state, { title: "Name the branch", ask: { type: "form", fields: [nameField] } });
      const id = lastId(state);
      const at = page("react", state);
      const input = at.card(id).querySelector<HTMLInputElement>("input")!;
      input.focus();
      input.value = "fix/";
      at.set(settleQuestion(at.state, id, "withdrawn"));
      await settle();
      const line = at.card(id).querySelector<HTMLElement>("[data-part=outcome]")!;
      expect(document.activeElement).toBe(line);
      expect(at.answers).toEqual([]);
    });

    it("goes to that line too when the turn ends under an open question", async () => {
      const { state, ids } = asking(1);
      const at = page("react", state);
      at.button("Reject", at.card(ids[0])).focus();
      // the store cancels what was still being asked when the reader stops the turn
      at.set(endTurn(settleQuestion(at.state, ids[0], "cancelled"), 1, { kind: "stop", reason: "cancelled" }));
      await settle();
      expect(document.activeElement).toBe(at.card(ids[0]).querySelector("[data-part=outcome]"));
    });

    it("never moves because a question appeared", async () => {
      const at = page("react", startTurn(createChatState(), 1, []));
      // nothing has the focus
      at.set(ask(at.state, "Allow the first?"));
      await settle();
      frames();
      expect(document.activeElement).toBe(document.body);
      // the reader is writing
      at.composer.focus();
      at.set(ask(at.state, "Allow the second?"));
      await settle();
      frames();
      expect(document.activeElement).toBe(at.composer);
    });

    it("never moves while the reader is in a field somewhere else", async () => {
      const { state, ids } = asking(2);
      const at = page("react", state);
      wait();
      // answered with the pointer while the composer has the focus
      at.composer.focus();
      at.button("Allow", at.card(ids[0])).click();
      frames();
      await settle();
      expect(document.activeElement).toBe(at.composer);
      // and withdrawn under a reader who is typing elsewhere
      at.set(settleQuestion(at.state, ids[1], "withdrawn"));
      await settle();
      frames();
      expect(document.activeElement).toBe(at.composer);
    });

    it("stays with a reader who went to another field before the answer was drawn", async () => {
      const { state, ids } = asking(2);
      const at = page("react", state);
      const other = document.createElement("input");
      document.body.append(other);
      wait();
      const allowed = at.button("Allow", at.card(ids[0]));
      allowed.focus();
      allowed.click();
      // the button went away under the focus, and the reader is already somewhere else
      expect(document.activeElement).toBe(document.body);
      other.focus();
      frames();
      await settle();
      expect(document.activeElement).toBe(other);
      // and what happens to the other question later is not theirs to follow either
      at.set(settleQuestion(at.state, ids[1], "withdrawn"));
      await settle();
      frames();
      expect(document.activeElement).toBe(other);
    });

    it("does not come back for a reader who left the card before it ended", async () => {
      const { state, ids } = asking(1);
      const at = page("react", state);
      const reject = at.button("Reject", at.card(ids[0]));
      reject.focus();
      reject.blur();
      await settle();
      at.set(settleQuestion(at.state, ids[0], "withdrawn"));
      await settle();
      frames();
      expect(document.activeElement).toBe(document.body);
    });

    it("does not send the reader on to the next question when the one they are in is withdrawn", async () => {
      const { state, ids } = asking(2);
      const at = page("react", state);
      at.button("Allow", at.card(ids[0])).focus();
      at.set(settleQuestion(at.state, ids[0], "withdrawn"));
      await settle();
      frames();
      expect(document.activeElement).toBe(at.card(ids[0]).querySelector("[data-part=outcome]"));
    });

    it("does not put focus back on a control that lost it without a word, when the transcript changes", async () => {
      // a browser takes focus off a control that is disabled or hidden under it, and tells nobody
      const { state, ids } = asking(1);
      const at = page("react", state);
      const reject = at.button("Reject", at.card(ids[0]));
      reject.focus();
      reject.addEventListener("focusout", (e) => e.stopPropagation(), { once: true });
      reject.blur();
      await settle();
      expect(document.activeElement).toBe(document.body);
      at.set(appendChunk(at.state, "agent", { type: "text", text: "More. " }, { messageId: "m" }));
      await settle();
      frames();
      expect(reject.isConnected).toBe(true);
      expect(document.activeElement).toBe(document.body);
    });

    it("leaves focus where it is while the transcript grows around the card that holds it", async () => {
      const { state, ids } = asking(1);
      const at = page("react", state);
      const reject = at.button("Reject", at.card(ids[0]));
      reject.focus();
      let next = at.state;
      for (let i = 0; i < 5; i++) {
        next = appendChunk(next, "agent", { type: "text", text: `word ${i} ` }, { messageId: "m" });
        at.set(next);
        await settle();
      }
      frames();
      expect(document.activeElement).toBe(reject);
      expect(reject.isConnected).toBe(true);
    });
  });

  describe("coming and going", () => {
    it("takes off every listener it put on, and nothing answers afterwards", async () => {
      const { state, ids } = asking(1);
      const host = document.createElement("div");
      document.body.append(host);
      host.innerHTML = toHtml(chatThread({ items: state.items, turn: state.turn, idPrefix: P }));
      const list = host.querySelector<HTMLElement>("ol")!;
      const added = vi.spyOn(list, "addEventListener");
      const removed = vi.spyOn(list, "removeEventListener");
      const observed = vi.spyOn(MutationObserver.prototype, "observe");
      const unobserved = vi.spyOn(MutationObserver.prototype, "disconnect");
      const before = vi.getTimerCount();
      const onAnswer = vi.fn();
      const onOpen = vi.fn();
      const off = attachChat(list, { items: () => state.items, onAnswer, onOpen });
      expect(added.mock.calls.length).toBeGreaterThan(0);
      wait();
      off();
      const pairs = (calls: unknown[][]) => calls.map(([type, fn]) => [type, fn]);
      expect(pairs(removed.mock.calls)).toHaveLength(added.mock.calls.length);
      for (const pair of pairs(added.mock.calls)) expect(pairs(removed.mock.calls)).toContainEqual(pair);
      expect(vi.getTimerCount()).toBe(before);
      // and stops watching the list
      expect(observed.mock.calls.length).toBeGreaterThan(0);
      expect(observed.mock.calls.every(([node]) => node === list)).toBe(true);
      for (const observer of observed.mock.contexts) expect(unobserved.mock.contexts.includes(observer)).toBe(true);

      [...list.querySelectorAll("button")].find((el) => el.textContent?.trim() === "Allow")!.click();
      expect(onAnswer).not.toHaveBeenCalled();
      // a change after it is gone is nobody's business
      questionCard(list, ids[0])!.remove();
      await settle();
      frames();
      expect(document.activeElement).toBe(document.body);
      // taking it off twice is harmless
      expect(() => off()).not.toThrow();
    });

    it("takes its frames with it when it goes in the middle of an answer", () => {
      const { state, ids } = asking(2);
      const at = page("react", state);
      wait();
      const allowed = at.button("Allow", at.card(ids[0]));
      allowed.focus();
      allowed.click();
      const before = vi.getTimerCount();
      expect(before).toBeGreaterThan(0);
      at.off();
      // the frame it was waiting for is given back, not merely ignored when it comes
      expect(vi.getTimerCount()).toBe(before - 1);
      frames();
      expect(document.activeElement).toBe(document.body);
    });

    it.each<Renderer>(["react", "svelte"])(
      "keeps working when the transcript is drawn again from fresh VNodes (%s)",
      async (renderer) => {
        const { state, ids } = asking(2);
        const at = page(renderer, state, {}, false);
        const list = at.list;
        const before = at.card(ids[1]);
        // every drawing from here on is made of new VNodes: nothing is remembered
        let next = at.state;
        for (let i = 0; i < 4; i++) {
          next = appendChunk(next, "agent", { type: "text", text: `Working on it ${i}. ` }, { messageId: "m" });
          at.set(next);
          await settle();
        }
        expect(at.host.querySelector("ol[data-chat]")).toBe(list);
        expect(at.host.querySelectorAll("ol[data-chat]")).toHaveLength(1);
        expect(at.card(ids[1])).toBe(before);
        wait();
        const allowed = at.button("Allow", at.card(ids[0]));
        allowed.focus();
        allowed.click();
        expect(at.answers).toEqual([[ids[0], { type: "option", optionId: "yes" }]]);
        frames();
        await settle();
        // the same list, the answer drawn, focus on the question that is left
        expect(at.host.querySelector("ol[data-chat]")).toBe(list);
        expect(at.card(ids[0]).dataset.status).toBe("done");
        expect(at.card(ids[1]).contains(document.activeElement)).toBe(true);
        wait();
        at.button("Reject", at.card(ids[1])).click();
        expect(at.answers).toHaveLength(2);
        frames();
        await settle();
        expect(document.activeElement).toBe(at.composer);
      },
    );
  });
});
