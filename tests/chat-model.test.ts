// The neutral chat model: every rule of how a transcript grows and how a turn, a tool and a question change state.
// Every helper is called with a deep-frozen state, so a helper that mutates its input throws instead of passing.
import { describe, expect, it } from "vitest";
import * as model from "../src/core/chat/chat-model";
import type {
  ChatAnswer,
  ChatAsk,
  ChatMessage,
  ChatPart,
  ChatQuestion,
  ChatState,
  ChatThought,
  ChatTool,
} from "../src/core/chat/chat-model";
import {
  QUESTION_STATUS,
  answerLabel,
  answerOutcome,
  childrenOf,
  findTool,
  openQuestions,
} from "../src/core/chat/chat-model";
import { chatContinues } from "../src/core/chat/chat-thread";
import { STATUSES } from "../src/core/status";
import { readSchemaValues, schemaFields, type SchemaField, type SchemaRaw } from "../src/core/ui/schema-fields";

function deepFreeze<T>(value: T): T {
  if (typeof value !== "object" || value === null || Object.isFrozen(value)) return value;
  Object.freeze(value);
  for (const key of Object.keys(value)) deepFreeze((value as Record<string, unknown>)[key]);
  return value;
}
const frozen =
  <A extends unknown[], R>(fn: (...args: A) => R) =>
  (...args: A): R =>
    fn(...(args.map(deepFreeze) as A));

const createChatState = model.createChatState;
const appendChunk = frozen(model.appendChunk);
const upsertTool = frozen(model.upsertTool);
const setPlan = frozen(model.setPlan);
const openQuestion = frozen(model.openQuestion);
const settleQuestion = frozen(model.settleQuestion);
const addNotice = frozen(model.addNotice);
const startTurn = frozen(model.startTurn);
const endTurn = frozen(model.endTurn);
const chatRestore = frozen(model.chatRestore);
const stopWork = frozen(model.stopWork);
const upsertMessage = frozen(model.upsertMessage);
const upsertMessages = frozen(model.upsertMessages);

function prng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let x = a;
    x = Math.imul(x ^ (x >>> 15), x | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

const t = (text: string): ChatPart => ({ type: "text", text });
const END = { kind: "stop", reason: "end_turn" } as const;
const CANCELLED = { kind: "stop", reason: "cancelled" } as const;
const ALLOW: ChatAsk = {
  type: "options",
  options: [
    { id: "allow", label: "Allow", intent: "allow" },
    { id: "always", label: "Always allow", intent: "allow", lasting: true },
    { id: "reject", label: "Reject", intent: "reject" },
  ],
};
const URL_ASK: ChatAsk = { type: "url", url: "https://example.com/authorize?state=abc", host: "example.com" };

/** Runs steps over a state, each on a frozen input. */
const run = (state: ChatState, ...steps: ((s: ChatState) => ChatState)[]) => steps.reduce((s, step) => step(s), state);
const agent = (text: string, messageId?: string | null, parentId?: string) => (s: ChatState) =>
  appendChunk(s, "agent", t(text), { messageId, parentId });
const thought = (text: string, messageId?: string | null, parentId?: string) => (s: ChatState) =>
  appendChunk(s, "thought", t(text), { messageId, parentId });
const user = (text: string, messageId?: string | null) => (s: ChatState) =>
  appendChunk(s, "user", t(text), { messageId });
const tool = (patch: Partial<model.ChatToolPatch> & { toolCallId: string }) => (s: ChatState) => upsertTool(s, patch);
const ask =
  (title: string, extra: Partial<model.ChatQuestionInput> = {}) =>
  (s: ChatState) =>
    openQuestion(s, { title, ask: ALLOW, ...extra });
const turn =
  (n: number, text = "go") =>
  (s: ChatState) =>
    startTurn(s, n, text ? [t(text)] : []);

const last = (s: ChatState) => s.items[s.items.length - 1];
const shape = (s: ChatState) =>
  s.items.map((item) =>
    item.kind === "message"
      ? `${item.from}:${item.parts.map((p) => (p.type === "text" ? p.text : `[${p.type}]`)).join("")}`
      : item.kind === "thought"
        ? `thought:${item.text}`
        : item.kind === "tool"
          ? `tool:${item.toolCallId}`
          : `${item.kind}:${item.title}`,
  );
const toolOf = (s: ChatState, toolCallId: string) => findTool(s, toolCallId) as ChatTool;
const liveIds = (s: ChatState) =>
  s.items.filter((i) => (i.kind === "message" || i.kind === "thought") && i.live).map((i) => i.id);

describe("createChatState", () => {
  it("is an empty, idle, version 1 conversation that is plain JSON", () => {
    const state = createChatState();
    expect(state).toEqual({
      version: 1,
      seq: 0,
      items: [],
      turn: "idle",
      turns: [],
      plan: null,
      options: [],
      commands: [],
    });
    expect(JSON.parse(JSON.stringify(state))).toEqual(state);
    expect(createChatState()).not.toBe(state);
  });
});

describe("ids", () => {
  it("are a kind prefix plus the state's counter, never a protocol id, never reused", () => {
    const state = run(
      createChatState(),
      turn(1, "hello"),
      thought("hm", "m1"),
      agent("hi", "m1"),
      tool({ toolCallId: "t7" }),
      ask("May I?"),
      (s) => addNotice(s, { status: "idle", title: "Note" }),
    );
    expect(state.items.map((i) => i.id)).toEqual(["m1", "th2", "m3", "t4", "q5", "n6"]);
    expect(state.seq).toBe(6);
    // the thought and the answer of one protocol message are two items with two ids
    expect((state.items[1] as ChatThought).messageId).toBe("m1");
    expect((state.items[2] as ChatMessage).messageId).toBe("m1");
    // the tool's own protocol id happens to look like a generated one: the generated id does not care
    expect(toolOf(state, "t7").id).toBe("t4");
  });
  it("stay unique when the same protocol ids come round again", () => {
    let state = createChatState();
    for (let round = 0; round < 3; round++) {
      state = run(
        state,
        agent("a", "msg_1"),
        tool({ toolCallId: `call_${round}` }),
        agent("b", "msg_1"),
        ask("Again?"),
      );
      state = settleQuestion(state, last(state).id, "answered", { type: "option", optionId: "allow" });
    }
    const ids = state.items.map((i) => i.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toHaveLength(12);
  });
});

describe("appendChunk: grouping", () => {
  it("thought(m1), text(m1), tool call, text(m1): four items in arrival order", () => {
    const state = run(
      createChatState(),
      thought("thinking", "m1"),
      agent("Let me look.", "m1"),
      tool({ toolCallId: "c1" }),
      agent("Found it.", "m1"),
    );
    expect(shape(state)).toEqual(["thought:thinking", "agent:Let me look.", "tool:c1", "agent:Found it."]);
    expect(new Set(state.items.map((i) => i.id)).size).toBe(4);
  });
  it("the thought and the answer of one message do not close each other", () => {
    const state = run(createChatState(), thought("a", "m1"), agent("x", "m1"), thought("b", "m1"), agent("y", "m1"));
    expect(shape(state)).toEqual(["thought:ab", "agent:xy"]);
  });
  it("alternating message ids A, B, A, B open four items", () => {
    const state = run(createChatState(), agent("1", "A"), agent("2", "B"), agent("3", "A"), agent("4", "B"));
    expect(shape(state)).toEqual(["agent:1", "agent:2", "agent:3", "agent:4"]);
  });
  it("a chunk without an id between two chunks of m1 joins the same item", () => {
    const state = run(createChatState(), agent("one ", "m1"), agent("[notice] "), agent("two", "m1"));
    expect(shape(state)).toEqual(["agent:one [notice] two"]);
    expect((state.items[0] as ChatMessage).messageId).toBe("m1");
  });
  it("a chunk without an id joins the last item only when that is the same stream", () => {
    expect(shape(run(createChatState(), agent("a", "m1"), agent("b")))).toEqual(["agent:ab"]);
    expect(shape(run(createChatState(), agent("a"), agent("b"), agent("c")))).toEqual(["agent:abc"]);
    expect(shape(run(createChatState(), agent("a"), thought("b")))).toEqual(["agent:a", "thought:b"]);
    expect(shape(run(createChatState(), thought("a"), thought("b"), agent("c"), thought("d")))).toEqual([
      "thought:ab",
      "agent:c",
      "thought:d",
    ]);
    expect(shape(run(createChatState(), user("a"), agent("b"), user("c")))).toEqual(["user:a", "agent:b", "user:c"]);
    expect(shape(run(createChatState(), agent("a"), tool({ toolCallId: "c1" }), agent("b")))).toEqual([
      "agent:a",
      "tool:c1",
      "agent:b",
    ]);
  });
  it("null and the empty string mean no message id", () => {
    const state = run(createChatState(), agent("a", null), agent("b", ""), agent("c", undefined));
    expect(shape(state)).toEqual(["agent:abc"]);
    expect(state.items[0]).not.toHaveProperty("messageId");
  });
  it("a user chunk and an agent chunk with one message id are two messages", () => {
    const state = run(createChatState(), user("question", "m1"), agent("answer", "m1"), user(" more", "m1"));
    expect(shape(state)).toEqual(["user:question more", "agent:answer"]);
  });
  it("a new question or notice at the top level closes the message before it; patching an earlier tool does not", () => {
    const base = run(createChatState(), tool({ toolCallId: "c1" }), agent("Running", "m1"));
    expect(shape(run(base, tool({ toolCallId: "c1", status: "done" }), agent(" done", "m1")))).toEqual([
      "tool:c1",
      "agent:Running done",
    ]);
    expect(shape(run(base, ask("May I?"), agent(" after", "m1")))).toEqual([
      "tool:c1",
      "agent:Running",
      "question:May I?",
      "agent: after",
    ]);
    expect(shape(run(base, (s) => addNotice(s, { status: "idle", title: "Note" }), agent(" after", "m1")))).toEqual([
      "tool:c1",
      "agent:Running",
      "notice:Note",
      "agent: after",
    ]);
  });
  it("a question about a tool is drawn with that tool and does not split the text around it", () => {
    const base = run(createChatState(), tool({ toolCallId: "c1" }), agent("Waiting", "m1"));
    const state = run(base, ask("May I?", { toolId: toolOf(base, "c1").id }), agent(" still", "m1"));
    expect(shape(state)).toEqual(["tool:c1", "agent:Waiting still", "question:May I?"]);
  });
  it("the reader's own copy of a prompt is never continued by what the agent echoes", () => {
    const state = run(createChatState(), turn(1, "go"), user("go"), user(" on"));
    expect(shape(state)).toEqual(["user:go", "user:go on"]);
    expect(state.items[0]).toMatchObject({ local: true, turn: 1 });
    expect(state.items[1]).not.toHaveProperty("local");
    expect(state.items[1]).not.toHaveProperty("turn");
    // once the turn has ended it is an ordinary message
    const ended = run(createChatState(), turn(1, "go"), (s) => endTurn(s, 1, END), user(" late"));
    expect(shape(ended)).toEqual(["user:go late"]);
  });
  it("thought chunks that are not text are ignored: the same state object comes back", () => {
    const state = run(createChatState(), thought("a"));
    expect(appendChunk(state, "thought", { type: "image", src: "data:image/png;base64,AA==" })).toBe(state);
    expect(appendChunk(state, "thought", { type: "other", label: "Audio" }, { messageId: "m9" })).toBe(state);
  });
  it("an empty text chunk changes nothing", () => {
    const state = run(createChatState(), agent("a"));
    expect(appendChunk(state, "agent", t(""))).toBe(state);
    expect(appendChunk(createChatState(), "agent", t("")).items).toEqual([]);
  });
  it("adjacent text concatenates; other parts stay separate parts in order", () => {
    const link: ChatPart = { type: "link", href: "file:///a.ts", label: "a.ts" };
    const image: ChatPart = { type: "image", src: "data:image/png;base64,AA==" };
    const state = run(
      createChatState(),
      agent("See "),
      agent("this: "),
      (s) => appendChunk(s, "agent", link),
      (s) => appendChunk(s, "agent", image),
      agent(" and"),
      agent(" that"),
    );
    expect(state.items).toHaveLength(1);
    expect((state.items[0] as ChatMessage).parts).toEqual([t("See this: "), link, image, t(" and that")]);
  });
});

describe("appendChunk: output that belongs to a tool (subagents)", () => {
  const base = run(createChatState(), tool({ toolCallId: "task1" }), tool({ toolCallId: "task2" }));
  const p1 = toolOf(base, "task1").id;
  const p2 = toolOf(base, "task2").id;

  it("two subagents streaming in turns each keep ONE message under their own tool", () => {
    const state = run(
      base,
      agent("Hel", "a", p1),
      agent("Wor", "b", p2),
      agent("lo", "a", p1),
      agent("ld", "b", p2),
      agent("!", "a", p1),
    );
    expect(shape(state)).toEqual(["tool:task1", "tool:task2", "agent:Hello!", "agent:World"]);
    expect(childrenOf(state.items, p1).map((i) => (i as ChatMessage).parts)).toEqual([[t("Hello!")]]);
    expect(childrenOf(state.items, p2).map((i) => (i as ChatMessage).parts)).toEqual([[t("World")]]);
    expect((state.items[2] as ChatMessage).parentId).toBe(p1);
  });
  it("the parent is part of the identity: one message id under two parents is two messages", () => {
    const state = run(base, agent("x", "same", p1), agent("y", "same", p2), agent("z", "same"));
    expect(shape(state)).toEqual(["tool:task1", "tool:task2", "agent:x", "agent:y", "agent:z"]);
    expect(state.items.slice(2).map((i) => (i as ChatMessage).parentId)).toEqual([p1, p2, undefined]);
  });
  it("the main agent's text is not broken by what a subagent says, and the reverse", () => {
    const state = run(
      base,
      agent("Main ", "m"),
      thought("sub thinks", "s", p1),
      agent("sub says", "s", p1),
      agent("continues", "m"),
      agent("", "m"),
    );
    expect(shape(state)).toEqual([
      "tool:task1",
      "tool:task2",
      "agent:Main continues",
      "thought:sub thinks",
      "agent:sub says",
    ]);
  });
  it("chunks without an id are kept apart by parent too", () => {
    const state = run(base, agent("a", null, p1), agent("b", null, p2), agent("c", null, p1), agent("d"));
    expect(shape(state)).toEqual(["tool:task1", "tool:task2", "agent:ac", "agent:b", "agent:d"]);
  });
  it("a tool inside the parent closes the parent's stream, not the top level's", () => {
    const state = run(
      base,
      agent("top ", "m"),
      agent("in ", "s", p1),
      tool({ toolCallId: "nested", parentId: p1 }),
      agent("after", "s", p1),
      agent("level", "m"),
    );
    expect(shape(state)).toEqual([
      "tool:task1",
      "tool:task2",
      "agent:top level",
      "agent:in ",
      "tool:nested",
      "agent:after",
    ]);
    expect(childrenOf(state.items, p1).map((i) => i.id)).toEqual([
      state.items[3].id,
      state.items[4].id,
      state.items[5].id,
    ]);
  });
});

describe("live", () => {
  it("with no turn in flight chunks are applied but nothing is live", () => {
    const state = run(createChatState(), thought("a"), agent("b"), agent("c"));
    expect(shape(state)).toEqual(["thought:a", "agent:bc"]);
    expect(liveIds(state)).toEqual([]);
    expect(state.turn).toBe("idle");
    for (const item of state.items) expect(item).not.toHaveProperty("live");
  });
  it("at most one item is live: the one written to last", () => {
    let state = run(createChatState(), turn(1), thought("a", "m1"));
    expect(liveIds(state)).toEqual([state.items[1].id]);
    state = run(state, agent("b", "m1"));
    expect(liveIds(state)).toEqual([state.items[2].id]);
    state = run(state, thought("c", "m1")); // back to the thought, which is still open
    expect(liveIds(state)).toEqual([state.items[1].id]);
    state = run(state, agent("d", "m2"));
    expect(liveIds(state)).toEqual([last(state).id]);
  });
  it("a new tool, question or notice closes the live item; patching a tool does not", () => {
    const streaming = run(createChatState(), turn(1), tool({ toolCallId: "c0" }), agent("a"));
    expect(liveIds(streaming)).toHaveLength(1);
    expect(liveIds(run(streaming, tool({ toolCallId: "c1" })))).toEqual([]);
    expect(liveIds(run(streaming, ask("May I?")))).toEqual([]);
    expect(liveIds(run(streaming, (s) => addNotice(s, { status: "idle", title: "x" })))).toEqual([]);
    expect(liveIds(run(streaming, tool({ toolCallId: "c0", status: "running" })))).toHaveLength(1);
  });
  it("the reader's own message is never live, and its arrival closes the agent's", () => {
    const state = run(createChatState(), turn(1), agent("a"), user("typed elsewhere"));
    expect(liveIds(state)).toEqual([]);
    expect(liveIds(run(createChatState(), turn(1)))).toEqual([]);
    expect(liveIds(run(createChatState(), turn(1), agent("a"), turn(2, "next")))).toEqual([]);
  });
  it("the end of the LAST turn in flight clears it; the end of one of two does not", () => {
    const two = run(createChatState(), turn(1), turn(2, "queued"), agent("a"));
    expect(liveIds(two)).toHaveLength(1);
    const one = endTurn(two, 1, END);
    expect(liveIds(one)).toHaveLength(1);
    expect(one.turn).toBe("running");
    const none = endTurn(one, 2, END);
    expect(liveIds(none)).toEqual([]);
    expect(last(none)).not.toHaveProperty("live");
    expect(none.turn).toBe("idle");
  });
  it("a state that claims a live item with no turn in flight is put right by the next chunk", () => {
    const stale: ChatState = {
      ...createChatState(),
      seq: 1,
      items: [{ kind: "message", id: "m1", from: "agent", parts: [t("a")], live: true }],
    };
    const next = run(stale, agent("b"));
    expect(next.items).toEqual([{ kind: "message", id: "m1", from: "agent", parts: [t("ab")] }]);
  });
  it("a chunk that arrives after the turn ended is applied and takes the flag off, not on", () => {
    const ended = endTurn(run(createChatState(), turn(1), agent("a", "m1")), 1, END);
    const late = run(ended, agent(" late", "m1"));
    expect(shape(late)).toEqual(["user:go", "agent:a late"]);
    expect(liveIds(late)).toEqual([]);
  });
});

describe("structural sharing", () => {
  it("an untouched item keeps its identity through every kind of change", () => {
    const base = run(
      createChatState(),
      turn(1),
      thought("t"),
      agent("first"),
      tool({ toolCallId: "c1" }),
      ask("Q?"),
      agent("second"),
    );
    const steps: ((s: ChatState) => ChatState)[] = [
      agent(" more"),
      tool({ toolCallId: "c1", status: "running" }),
      tool({ toolCallId: "c2" }),
      (s) => settleQuestion(s, "q5", "answered", { type: "option", optionId: "allow" }),
      (s) => setPlan(s, [{ title: "Step", status: "running" }]),
      (s) => addNotice(s, { status: "idle", title: "x" }),
      (s) => endTurn(s, 1, END),
    ];
    const touched: Record<number, string[]> = {
      0: ["m6"],
      1: ["t4"],
      2: ["m6"],
      3: ["q5"],
      4: [],
      5: ["m6"],
      6: ["m1", "t4", "m6"],
    };
    steps.forEach((step, n) => {
      const next = step(base);
      expect(next, `step ${n}`).not.toBe(base);
      for (const item of base.items) {
        const after = next.items.find((i) => i.id === item.id);
        if (touched[n].includes(item.id)) expect(after, `step ${n} ${item.id}`).not.toBe(item);
        else expect(after, `step ${n} ${item.id}`).toBe(item);
      }
    });
  });
  it("a helper that changes nothing returns the SAME state object", () => {
    const base = run(
      createChatState(),
      tool({ toolCallId: "c1", title: "Read a.ts", toolKind: "read", status: "running" }),
      ask("Q?"),
      (s) => setPlan(s, [{ title: "Step", status: "queued", priority: "high" }]),
    );
    const settled = settleQuestion(base, "q2", "declined", { type: "decline" });
    expect(upsertTool(base, { toolCallId: "c1" })).toBe(base);
    expect(upsertTool(base, { toolCallId: "c1", title: "Read a.ts", toolKind: "read", status: "running" })).toBe(base);
    expect(
      upsertTool(base, { toolCallId: "c1", title: null, name: "Read", status: null, content: null, parentId: null }),
    ).toBe(base);
    expect(setPlan(base, [{ title: "Step", status: "queued", priority: "high" }])).toBe(base);
    expect(setPlan(createChatState(), null).plan).toBeNull();
    const empty = createChatState();
    expect(setPlan(empty, null)).toBe(empty);
    expect(settleQuestion(base, "q404", "answered")).toBe(base);
    expect(settleQuestion(settled, "q2", "answered", { type: "option", optionId: "allow" })).toBe(settled);
    expect(endTurn(base, 9, END)).toBe(base);
    const running = startTurn(base, 1, [t("go")]);
    expect(startTurn(running, 1, [t("again")])).toBe(running);
    const clean = chatRestore(settled);
    expect(chatRestore(clean)).toBe(clean);
  });
  it("appending to a long transcript leaves every other item untouched", () => {
    let state = run(createChatState(), turn(1));
    for (let i = 0; i < 200; i++) state = run(state, agent(`message ${i}`, `m${i}`), tool({ toolCallId: `c${i}` }));
    const next = run(state, agent("tail", "m-last"), agent(" grows", "m-last"));
    expect(next.items).toHaveLength(state.items.length + 1);
    // the item that was live before is the only old one that changes; here the last old item is a tool, so none do
    state.items.forEach((item, i) => expect(next.items[i]).toBe(item));
  });
});

describe("tools", () => {
  it("is created by whatever arrives first, with safe defaults", () => {
    const state = run(createChatState(), tool({ toolCallId: "c1" }));
    expect(state.items).toEqual([
      {
        kind: "tool",
        id: "t1",
        toolCallId: "c1",
        title: "Tool call",
        toolKind: "other",
        status: "queued",
        reported: "queued",
        content: [],
        locations: [],
      },
    ]);
  });
  it("is titled by its name, then by its title once one arrives; a name never replaces a real title", () => {
    expect(toolOf(run(createChatState(), tool({ toolCallId: "c1", name: "Bash" })), "c1").title).toBe("Bash");
    expect(
      toolOf(run(createChatState(), tool({ toolCallId: "c1", name: "Bash", title: "Run tests" })), "c1").title,
    ).toBe("Run tests");
    const late = run(createChatState(), tool({ toolCallId: "c1" }), tool({ toolCallId: "c1", name: "Bash" }));
    expect(toolOf(late, "c1").title).toBe("Bash");
    const titled = run(late, tool({ toolCallId: "c1", title: "Run tests" }), tool({ toolCallId: "c1", name: "Other" }));
    expect(toolOf(titled, "c1").title).toBe("Run tests");
    expect(toolOf(run(titled, tool({ toolCallId: "c1", title: "  " })), "c1").title).toBe("Run tests");
  });
  it("patches field by field: omitted and null leave a field alone, content and locations replace", () => {
    const diff = { type: "diff" as const, path: "a.ts", oldText: null, newText: "x" };
    const created = run(
      createChatState(),
      tool({
        toolCallId: "c1",
        title: "Edit a.ts",
        toolKind: "edit",
        status: "running",
        content: [diff, { type: "parts", parts: [t("one")] }],
        locations: [{ path: "a.ts", line: 3 }, { path: "b.ts" }],
        input: { path: "a.ts" },
      }),
    );
    const patched = run(
      created,
      tool({ toolCallId: "c1", status: "done", content: [{ type: "parts", parts: [t("two")] }], output: "ok" }),
    );
    expect(toolOf(patched, "c1")).toEqual({
      kind: "tool",
      id: "t1",
      toolCallId: "c1",
      title: "Edit a.ts",
      toolKind: "edit",
      status: "done",
      reported: "done",
      content: [{ type: "parts", parts: [t("two")] }],
      locations: [{ path: "a.ts", line: 3 }, { path: "b.ts" }],
      input: { path: "a.ts" },
      output: "ok",
    });
    const nulls = run(
      patched,
      tool({
        toolCallId: "c1",
        title: null,
        toolKind: null,
        status: null,
        content: null,
        locations: null,
        input: null,
        output: null,
      }),
    );
    expect(nulls).toBe(patched);
    expect(toolOf(run(patched, tool({ toolCallId: "c1", locations: [] })), "c1").locations).toEqual([]);
    expect(toolOf(run(patched, tool({ toolCallId: "c1", toolKind: "execute" })), "c1").toolKind).toBe("execute");
  });
  it("never moves, and a second creation for a known id is a patch", () => {
    const state = run(
      createChatState(),
      tool({ toolCallId: "c1", title: "First" }),
      agent("text"),
      tool({ toolCallId: "c2", title: "Second" }),
      tool({ toolCallId: "c1", title: "First again", status: "done" }),
    );
    expect(shape(state)).toEqual(["tool:c1", "agent:text", "tool:c2"]);
    expect(toolOf(state, "c1")).toMatchObject({ id: "t1", title: "First again", status: "done" });
    expect(findTool(state, "nope")).toBeUndefined();
  });
  it("takes a parent on creation or later, and never itself", () => {
    const base = run(createChatState(), tool({ toolCallId: "task" }), tool({ toolCallId: "child" }));
    const parent = toolOf(base, "task").id;
    const linked = run(
      base,
      tool({ toolCallId: "child", parentId: parent }),
      tool({ toolCallId: "task", parentId: parent }),
    );
    expect(toolOf(linked, "child").parentId).toBe(parent);
    expect(toolOf(linked, "task")).not.toHaveProperty("parentId");
    expect(childrenOf(linked.items, parent)).toEqual([toolOf(linked, "child")]);
  });
});

describe("tools and questions: blocked is derived", () => {
  const base = run(createChatState(), tool({ toolCallId: "task", status: "running" }), (s) =>
    run(s, tool({ toolCallId: "agent", status: "running", parentId: toolOf(s, "task").id })),
  );
  const nested = run(
    base,
    tool({ toolCallId: "edit", status: "queued", parentId: toolOf(base, "agent").id }),
    tool({ toolCallId: "other", status: "running" }),
  );
  const statuses = (s: ChatState) =>
    Object.fromEntries(
      s.items.filter((i): i is ChatTool => i.kind === "tool").map((i) => [i.toolCallId, `${i.status}/${i.reported}`]),
    );

  it("a tool with an open question reads blocked, and so does every tool it runs inside (depth 1 and 2)", () => {
    const asked = run(nested, ask("Edit a.ts?", { toolId: toolOf(nested, "edit").id }));
    expect(statuses(asked)).toEqual({
      task: "blocked/running",
      agent: "blocked/running",
      edit: "blocked/queued",
      other: "running/running",
    });
    const middle = run(nested, ask("Run?", { toolId: toolOf(nested, "agent").id }));
    expect(statuses(middle)).toEqual({
      task: "blocked/running",
      agent: "blocked/running",
      edit: "queued/queued",
      other: "running/running",
    });
  });
  it("goes back to what the agent reported when the question ends, whichever way it ends", () => {
    const asked = run(nested, ask("Edit a.ts?", { toolId: toolOf(nested, "edit").id }));
    for (const outcome of ["answered", "declined", "cancelled", "withdrawn"] as const)
      expect(statuses(settleQuestion(asked, last(asked).id, outcome))).toEqual(statuses(nested));
  });
  it("shows the newest report once unblocked: updates that arrive while blocked change `reported` only", () => {
    const asked = run(nested, ask("Edit a.ts?", { toolId: toolOf(nested, "edit").id }));
    const updated = run(
      asked,
      tool({ toolCallId: "edit", status: "running" }),
      tool({ toolCallId: "task", status: "failed" }),
    );
    expect(statuses(updated)).toMatchObject({ edit: "blocked/running", task: "blocked/failed" });
    expect(
      statuses(settleQuestion(updated, last(asked).id, "answered", { type: "option", optionId: "allow" })),
    ).toMatchObject({
      edit: "running/running",
      task: "failed/failed",
    });
  });
  it("stays blocked until the last of several questions ends; a page that is awaited does not block", () => {
    const id = toolOf(nested, "edit").id;
    const two = run(
      nested,
      ask("One?", { toolId: id }),
      ask("Two?", { toolId: id }),
      ask("Open a page", { toolId: id, ask: URL_ASK }),
    );
    const [q1, q2, q3] = openQuestions(two).map((q) => q.id);
    const one = settleQuestion(two, q1, "answered", { type: "option", optionId: "allow" });
    expect(statuses(one).edit).toBe("blocked/queued");
    const awaiting = settleQuestion(settleQuestion(one, q2, "cancelled"), q3, "awaiting", { type: "accept" });
    expect(statuses(awaiting)).toEqual(statuses(nested));
    expect(openQuestions(awaiting)).toEqual([]);
  });
  it("a question that names a tool that is not there blocks nothing and breaks nothing", () => {
    const asked = run(nested, ask("Ghost?", { toolId: "t999" }));
    expect(statuses(asked)).toEqual(statuses(nested));
  });
  it("a tool that becomes a parent while its child is blocked becomes blocked", () => {
    const flat = run(createChatState(), tool({ toolCallId: "task", status: "running" }), tool({ toolCallId: "edit" }));
    const asked = run(flat, ask("Edit?", { toolId: toolOf(flat, "edit").id }));
    expect(statuses(asked)).toEqual({ task: "running/running", edit: "blocked/queued" });
    const linked = run(asked, tool({ toolCallId: "edit", parentId: toolOf(flat, "task").id }));
    expect(statuses(linked)).toEqual({ task: "blocked/running", edit: "blocked/queued" });
  });
  it("a loop of parents does not hang", () => {
    const a: ChatTool = {
      kind: "tool",
      id: "t1",
      toolCallId: "a",
      title: "A",
      toolKind: "other",
      status: "running",
      reported: "running",
      content: [],
      locations: [],
      parentId: "t2",
    };
    const b: ChatTool = { ...a, id: "t2", toolCallId: "b", title: "B", parentId: "t1" };
    const looped: ChatState = { ...createChatState(), seq: 2, items: [a, b] };
    const asked = run(looped, ask("Loop?", { toolId: "t1" }));
    expect(statuses(asked)).toEqual({ a: "blocked/running", b: "blocked/running" });
    expect(statuses(settleQuestion(asked, last(asked).id, "cancelled"))).toEqual({
      a: "running/running",
      b: "running/running",
    });
  });
});

describe("questions", () => {
  it("QUESTION_STATUS is the one table from where a question stands to the status it shows", () => {
    expect(QUESTION_STATUS).toEqual({
      open: "blocked",
      awaiting: "queued",
      answered: "done",
      declined: "done",
      cancelled: "idle",
      withdrawn: "idle",
    });
    for (const status of Object.values(QUESTION_STATUS)) expect(STATUSES).toContain(status);
  });
  it("opens blocked, as the last item, with the fields it was given and no outcome", () => {
    const state = run(createChatState(), agent("before"), ask("Run npm test?", { detail: "In ./app", turn: 4 }));
    expect(last(state)).toEqual({
      kind: "question",
      id: "q2",
      title: "Run npm test?",
      detail: "In ./app",
      ask: ALLOW,
      status: "blocked",
      turn: 4,
    });
    expect(Object.keys(run(createChatState(), ask("Bare?")).items[0]).sort()).toEqual([
      "ask",
      "id",
      "kind",
      "status",
      "title",
    ]);
  });
  it("each outcome sets the status from the table and keeps the answer and its label", () => {
    const open = run(createChatState(), ask("Run?"));
    const answered = settleQuestion(open, "q1", "answered", { type: "option", optionId: "always" });
    expect(answered.items[0]).toMatchObject({
      status: "done",
      outcome: "answered",
      answer: { type: "option", optionId: "always" },
      answerLabel: "Always allow",
    });
    expect(settleQuestion(open, "q1", "cancelled").items[0]).toEqual({
      ...open.items[0],
      status: "idle",
      outcome: "cancelled",
    });
    expect(settleQuestion(open, "q1", "withdrawn").items[0]).toMatchObject({ status: "idle", outcome: "withdrawn" });
    expect(settleQuestion(open, "q1", "declined", { type: "decline" }).items[0]).toMatchObject({
      status: "done",
      outcome: "declined",
    });
    expect(settleQuestion(open, "q1", "declined", { type: "decline" }).items[0]).not.toHaveProperty("answerLabel");
  });
  it("the first settlement wins", () => {
    const open = run(createChatState(), ask("Run?"));
    const first = settleQuestion(open, "q1", "cancelled");
    for (const outcome of ["answered", "declined", "cancelled", "withdrawn", "awaiting"] as const)
      expect(settleQuestion(first, "q1", outcome, { type: "option", optionId: "allow" })).toBe(first);
    expect(settleQuestion(open, "q1", "open" as never)).toBe(open);
    expect(settleQuestion(open, "q1", "bogus" as never)).toBe(open);
  });
  it("an awaited page can still end: answered with its own label, or cancelled; it is not open meanwhile", () => {
    const open = run(createChatState(), ask("Sign in", { ask: URL_ASK }));
    const awaiting = settleQuestion(open, "q1", "awaiting", { type: "accept" });
    expect(awaiting.items[0]).toMatchObject({ status: "queued", outcome: "awaiting", answerLabel: "example.com" });
    expect(openQuestions(awaiting)).toEqual([]);
    expect(settleQuestion(awaiting, "q1", "awaiting", { type: "accept" })).toBe(awaiting);
    const done = settleQuestion(awaiting, "q1", "answered", undefined, "The page reported it is finished");
    expect(done.items[0]).toMatchObject({
      status: "done",
      outcome: "answered",
      answer: { type: "accept" },
      answerLabel: "The page reported it is finished",
    });
    expect(settleQuestion(awaiting, "q1", "cancelled").items[0]).toMatchObject({
      status: "idle",
      outcome: "cancelled",
      answerLabel: "example.com",
    });
    expect(settleQuestion(done, "q1", "cancelled")).toBe(done);
  });
  it("openQuestions lists what waits on the reader, oldest first", () => {
    const state = run(createChatState(), ask("One?"), agent("x"), ask("Two?"), ask("Three?"));
    expect(openQuestions(state).map((q) => q.title)).toEqual(["One?", "Two?", "Three?"]);
    const some = settleQuestion(state, openQuestions(state)[1].id, "answered", { type: "option", optionId: "allow" });
    expect(openQuestions(some).map((q) => q.title)).toEqual(["One?", "Three?"]);
    expect(openQuestions(createChatState())).toEqual([]);
  });
});

const FIELDS: SchemaField[] = [
  {
    type: "select",
    key: "question_0",
    label: "Library",
    required: false,
    options: [
      { value: "date-fns", label: "date-fns (small)" },
      { value: "dayjs", label: "dayjs" },
    ],
    other: { key: "question_0_custom", label: "Other" },
  },
  {
    type: "multiselect",
    key: "targets",
    label: "Targets",
    required: true,
    options: [
      { value: "npm", label: "npm" },
      { value: "docker", label: "Docker" },
    ],
    other: { key: "targets_custom", label: "Other" },
  },
  { type: "number", key: "retries", label: "Retries", required: false, integer: true },
  { type: "number", key: "ratio", label: "Ratio", required: false, integer: false },
  { type: "boolean", key: "dryRun", label: "Dry run", required: false },
  { type: "text", key: "notes", label: "Notes", required: false },
  { type: "unsupported", key: "odd", label: "Odd", required: false, reason: "x" },
];
const FORM: ChatAsk = { type: "form", fields: FIELDS };

describe("answerLabel", () => {
  const label = (askOf: ChatAsk, answer: ChatAnswer) => answerLabel({ ask: askOf }, answer);
  it("an option: its label, or the id when it was never offered", () => {
    expect(label(ALLOW, { type: "option", optionId: "always" })).toBe("Always allow");
    expect(label(ALLOW, { type: "option", optionId: "ghost" })).toBe("ghost");
  });
  it("a page: the host", () => {
    expect(label(URL_ASK, { type: "accept" })).toBe("example.com");
  });
  it("a form: the answered fields in field order, choices by their labels, Other by its text", () => {
    expect(
      label(FORM, {
        type: "form",
        values: { notes: "ship it", dryRun: false, retries: 2, targets: ["docker", "npm"], question_0: "date-fns" },
      }),
    ).toBe("Library: date-fns (small); Targets: Docker, npm; Retries: 2; Dry run: No; Notes: ship it");
    expect(
      label(FORM, {
        type: "form",
        values: { question_0_custom: "luxon", targets: [], targets_custom: "brew", dryRun: true },
      }),
    ).toBe("Library: luxon; Targets: brew; Dry run: Yes");
    expect(label(FORM, { type: "form", values: { targets: ["npm"], targets_custom: "brew" } })).toBe(
      "Targets: npm, brew",
    );
  });
  it("a one-field form gives the value alone", () => {
    const one: ChatAsk = { type: "form", fields: [FIELDS[0]] };
    expect(label(one, { type: "form", values: { question_0: "dayjs" } })).toBe("dayjs");
    expect(label(one, { type: "form", values: { question_0_custom: "my own\n  pick" } })).toBe("my own pick");
  });
  it("is one line of at most 120 characters, cut on a code point", () => {
    const long = label(FORM, { type: "form", values: { notes: "🙂".repeat(300) } }) as string;
    expect([...long]).toHaveLength(120);
    expect(long.endsWith("🙂…")).toBe(true);
    expect(long.startsWith("Notes: 🙂")).toBe(true);
    const exact = label(
      { type: "form", fields: FIELDS.filter((f) => f.key === "notes") },
      { type: "form", values: { notes: "x".repeat(120) } },
    );
    expect(exact).toBe("x".repeat(120));
  });
  it("is undefined when there is nothing to say", () => {
    expect(label(FORM, { type: "form", values: {} })).toBeUndefined();
    expect(label(FORM, { type: "form", values: { targets: [] } })).toBeUndefined();
    expect(label(FORM, { type: "decline" })).toBeUndefined();
    expect(label(ALLOW, { type: "cancel" })).toBeUndefined();
    expect(label(ALLOW, { type: "accept" })).toBeUndefined();
    expect(label(URL_ASK, { type: "form", values: { a: "b" } })).toBeUndefined();
  });
});

describe("answerOutcome: which answers fit which ask", () => {
  const form = (values: unknown): ChatAnswer => ({ type: "form", values: values as never });
  it("options: an offered option or cancel", () => {
    expect(answerOutcome(ALLOW, { type: "option", optionId: "reject" })).toBe("answered");
    expect(answerOutcome(ALLOW, { type: "option", optionId: "ghost" })).toBeNull();
    expect(answerOutcome(ALLOW, { type: "cancel" })).toBe("cancelled");
    expect(answerOutcome(ALLOW, { type: "decline" })).toBeNull();
    expect(answerOutcome(ALLOW, { type: "accept" })).toBeNull();
    expect(answerOutcome(ALLOW, form({}))).toBeNull();
    expect(answerOutcome({ type: "options", options: [] }, { type: "cancel" })).toBe("cancelled");
    expect(answerOutcome({ type: "options", options: [] }, { type: "option", optionId: "" })).toBeNull();
  });
  it("url: accept leads to awaiting; decline and cancel end it", () => {
    expect(answerOutcome(URL_ASK, { type: "accept" })).toBe("awaiting");
    expect(answerOutcome(URL_ASK, { type: "decline" })).toBe("declined");
    expect(answerOutcome(URL_ASK, { type: "cancel" })).toBe("cancelled");
    expect(answerOutcome(URL_ASK, { type: "option", optionId: "allow" })).toBeNull();
    expect(answerOutcome(URL_ASK, form({}))).toBeNull();
  });
  it("unsupported: only cancel", () => {
    const unsupported: ChatAsk = { type: "unsupported", reason: "Unknown mode" };
    expect(answerOutcome(unsupported, { type: "cancel" })).toBe("cancelled");
    for (const answer of [
      { type: "decline" },
      { type: "accept" },
      { type: "option", optionId: "x" },
      form({}),
    ] as ChatAnswer[])
      expect(answerOutcome(unsupported, answer)).toBeNull();
  });
  it("form: values that fit the fields, decline, or cancel", () => {
    expect(answerOutcome(FORM, { type: "decline" })).toBe("declined");
    expect(answerOutcome(FORM, { type: "cancel" })).toBe("cancelled");
    expect(answerOutcome(FORM, { type: "accept" })).toBeNull();
    expect(answerOutcome(FORM, form({ targets: ["npm"] }))).toBe("answered");
    expect(
      answerOutcome(
        FORM,
        form({ targets: [], targets_custom: "brew", question_0_custom: "luxon", retries: 2, dryRun: true, notes: "x" }),
      ),
    ).toBe("answered");
    expect(answerOutcome({ type: "form", fields: [] }, form({}))).toBe("answered");
  });
  it("form: refuses values that could not have come from the fields", () => {
    const bad: unknown[] = [
      {}, // targets is required
      { targets: [] }, // required and nothing chosen
      { targets: "npm" },
      { targets: ["npm", "ghost"] },
      { targets: ["npm"], question_0: "ghost" },
      { targets: ["npm"], question_0: 3 },
      { targets: ["npm"], retries: 1.5 },
      { targets: ["npm"], retries: "2" },
      { targets: ["npm"], retries: NaN },
      { targets: ["npm"], ratio: NaN },
      { targets: ["npm"], ratio: Infinity },
      { targets: ["npm"], dryRun: "yes" },
      { targets: ["npm"], notes: 4 },
      { targets: ["npm"], odd: "x" }, // a field that cannot be shown cannot be answered
      { targets: ["npm"], extra: "x" },
      { targets: ["npm"], toString: "x" },
      null,
      [],
      "x",
    ];
    for (const values of bad) expect(answerOutcome(FORM, form(values)), JSON.stringify(values)).toBeNull();
  });
  it("form: a required field that cannot be shown means the form cannot be accepted, only declined", () => {
    const blocked: ChatAsk = {
      type: "form",
      fields: [{ type: "unsupported", key: "odd", label: "Odd", required: true, reason: "x" }],
    };
    expect(answerOutcome(blocked, form({}))).toBeNull();
    expect(answerOutcome(blocked, { type: "decline" })).toBe("declined");
  });
  it("form: each required kind must be present; a required select may be answered through Other", () => {
    const fields: SchemaField[] = [
      { type: "text", key: "t", label: "T", required: true },
      { type: "number", key: "n", label: "N", required: true, integer: false },
      { type: "boolean", key: "b", label: "B", required: true },
      {
        type: "select",
        key: "s",
        label: "S",
        required: true,
        options: [{ value: "a", label: "A" }],
        other: { key: "s_custom", label: "Other" },
      },
    ];
    const full = { t: "x", n: 0.5, b: false, s: "a" };
    const askOf: ChatAsk = { type: "form", fields };
    expect(answerOutcome(askOf, form(full))).toBe("answered");
    expect(answerOutcome(askOf, form({ t: "x", n: 0.5, b: false, s_custom: "mine" }))).toBe("answered");
    for (const key of Object.keys(full)) {
      const { [key as keyof typeof full]: _gone, ...rest } = full;
      expect(answerOutcome(askOf, form(rest)), key).toBeNull();
    }
  });
  it("form: whatever the schema reader accepts, the model accepts (and says something about it)", () => {
    const schema = {
      properties: {
        channel: {
          type: "string",
          oneOf: [
            { const: "stable", title: "Stable" },
            { const: "beta", title: "Beta" },
          ],
        },
        channel_custom: { type: "string", title: "Other" },
        targets: { type: "array", minItems: 1, items: { enum: ["npm", "docker"] } },
        targets_custom: { type: "string", title: "Other" },
        labels: { type: "array", items: { enum: ["bug", "feature"] } },
        notes: { type: "string", maxLength: 20 },
        when: { type: "string", format: "date-time" },
        retries: { type: "integer", minimum: 0 },
        ratio: { type: "number" },
        dryRun: { type: "boolean" },
        odd: { type: "_future" },
      },
      required: ["targets", "retries", "notes"],
    };
    // fold the two companions the way the ACP edge does
    const fields = schemaFields(schema).flatMap((field, i, all): SchemaField[] => {
      const next = all[i + 1];
      if (field.key.endsWith("_custom")) return [];
      if ((field.type === "select" || field.type === "multiselect") && next?.key === `${field.key}_custom`)
        return [{ ...field, other: { key: next.key, label: next.label } }];
      return [field];
    });
    const askOf: ChatAsk = { type: "form", fields };
    const random = prng(7);
    const pick = <T>(list: readonly T[]): T => list[Math.floor(random() * list.length)];
    let accepted = 0;
    for (let i = 0; i < 600; i++) {
      const raw: Record<string, SchemaRaw> = {};
      for (const field of fields) {
        const options = "options" in field ? field.options.map((o) => o.value) : [];
        raw[field.key] = {
          value:
            field.type === "boolean"
              ? random() < 0.5
              : field.type === "multiselect"
                ? options.filter(() => random() < 0.5)
                : field.type === "select"
                  ? pick([...options, ""])
                  : field.type === "number"
                    ? pick(field.integer ? ["3", "0", "", "1.5"] : ["0.5", "7", "", "abc"])
                    : pick(
                        field.type === "text" && field.format
                          ? ["", "2026-01-02T03:04", "soon"]
                          : ["x", "hello there", ""],
                      ),
          otherChosen: random() < 0.3,
          other: pick(["", "mine", undefined]),
        };
      }
      const read = readSchemaValues(fields, raw);
      if (!read.valid) continue;
      accepted++;
      expect(answerOutcome(askOf, { type: "form", values: read.values }), JSON.stringify(read.values)).toBe("answered");
      const said = answerLabel({ ask: askOf }, { type: "form", values: read.values }) as string;
      expect(said).toContain("targets: "); // required, so always answered
      expect([...said].length).toBeLessThanOrEqual(120);
    }
    expect(accepted).toBeGreaterThan(20);
  });
  it("garbage in place of an answer is not an answer", () => {
    for (const answer of [null, undefined, "allow", 3, {}, { type: "bogus" }])
      expect(answerOutcome(ALLOW, answer as never)).toBeNull();
  });
});

describe("turns", () => {
  it("startTurn adds the reader's message, local and marked with the turn, and the chat runs", () => {
    const state = startTurn(createChatState(), 1, [
      t("Fix "),
      t("the bug"),
      { type: "link", href: "file:///a.ts", label: "a.ts" },
    ]);
    expect(state).toMatchObject({ turn: "running", turns: [1], seq: 1 });
    expect(state.items).toEqual([
      {
        kind: "message",
        id: "m1",
        from: "user",
        parts: [t("Fix the bug"), { type: "link", href: "file:///a.ts", label: "a.ts" }],
        local: true,
        turn: 1,
      },
    ]);
  });
  it("a turn with nothing to show adds no message", () => {
    const state = startTurn(createChatState(), 1, []);
    expect(state).toMatchObject({ turn: "running", turns: [1], seq: 0, items: [] });
  });
  it("two turns in flight: the chat runs until the last one ends, whatever the order", () => {
    const two = run(createChatState(), turn(1), turn(2, "and then"));
    expect(two.turns).toEqual([1, 2]);
    expect(endTurn(two, 1, END)).toMatchObject({ turn: "running", turns: [2] });
    expect(endTurn(two, 2, END)).toMatchObject({ turn: "running", turns: [1] });
    expect(endTurn(endTurn(two, 2, END), 1, END)).toMatchObject({ turn: "idle", turns: [] });
  });
  it("an unknown or already ended turn changes nothing", () => {
    const ended = endTurn(run(createChatState(), turn(1)), 1, END);
    expect(endTurn(ended, 1, CANCELLED)).toBe(ended);
    expect(endTurn(ended, 2, { kind: "error", message: "x" })).toBe(ended);
  });
  it("end_turn: no notice, `local` cleared; finished tools and plan entries stay as the agent reported them", () => {
    const running = run(createChatState(), turn(1), tool({ toolCallId: "c1", status: "done" }), (s) =>
      setPlan(s, [{ title: "Step", status: "done" }]),
    );
    const ended = endTurn(running, 1, END);
    expect(shape(ended)).toEqual(["user:go", "tool:c1"]);
    expect(ended.items[0]).toEqual({ kind: "message", id: "m1", from: "user", parts: [t("go")], turn: 1 });
    expect(toolOf(ended, "c1")).toBe(toolOf(running, "c1"));
    expect(ended.plan).toBe(running.plan);
    expect(ended.turn).toBe("idle");
  });
  it("the last turn to end, whatever the reason, stops what the agent left unfinished: nothing runs on an idle chat", () => {
    const running = run(
      createChatState(),
      turn(1),
      tool({ toolCallId: "c1", status: "running" }),
      tool({ toolCallId: "c2" }),
      tool({ toolCallId: "c3", status: "done" }),
      (s) => setPlan(s, [{ title: "Step", status: "running" }]),
    );
    for (const reason of ["end_turn", "max_tokens", "max_turn_requests", "refusal"] as const) {
      const ended = endTurn(running, 1, { kind: "stop", reason });
      expect(toolOf(ended, "c1"), reason).toMatchObject({ status: "idle", note: "Stopped" });
      expect(toolOf(ended, "c2"), reason).toMatchObject({ status: "idle", note: "Stopped" });
      expect(toolOf(ended, "c3").status, reason).toBe("done");
      expect(ended.plan, reason).toEqual([{ title: "Step", status: "idle" }]);
      expect(ended.turn, reason).toBe("idle");
    }
    // the agent reports on it after all: the note goes and its word counts again
    const late = run(endTurn(running, 1, END), tool({ toolCallId: "c1", status: "done" }));
    expect(toolOf(late, "c1")).toMatchObject({ status: "done" });
    expect(toolOf(late, "c1")).not.toHaveProperty("note");
  });
  it("a turn that ends softly while another is in flight stops nothing", () => {
    const running = run(
      createChatState(),
      turn(1),
      turn(2, "and"),
      tool({ toolCallId: "c1", status: "running" }),
      (s) => setPlan(s, [{ title: "Step", status: "running" }]),
    );
    const ended = endTurn(running, 1, END);
    expect(toolOf(ended, "c1")).toBe(toolOf(running, "c1"));
    expect(ended.plan).toBe(running.plan);
    expect(ended.turn).toBe("running");
  });
  it("max_tokens and max_turn_requests: a blocked notice that says why", () => {
    const running = run(createChatState(), turn(1), tool({ toolCallId: "c1", status: "done" }));
    const tokens = endTurn(running, 1, { kind: "stop", reason: "max_tokens" });
    expect(last(tokens)).toEqual({
      kind: "notice",
      id: "n3",
      status: "blocked",
      title: "Stopped: output limit reached",
      reason: "max_tokens",
    });
    expect(toolOf(tokens, "c1")).toBe(toolOf(running, "c1"));
    expect(tokens.turn).toBe("idle");
    const steps = endTurn(running, 1, { kind: "stop", reason: "max_turn_requests" });
    expect(last(steps)).toMatchObject({
      status: "blocked",
      title: "Stopped: too many steps",
      reason: "max_turn_requests",
    });
  });
  it("cancelled: an idle notice 'Stopped'; tools still queued or running become idle and say so; running plan entries stop", () => {
    const running = run(
      createChatState(),
      turn(1),
      tool({ toolCallId: "queued" }),
      tool({ toolCallId: "running", status: "running" }),
      tool({ toolCallId: "done", status: "done" }),
      tool({ toolCallId: "failed", status: "failed" }),
      (s) =>
        setPlan(s, [
          { title: "A", status: "done" },
          { title: "B", status: "running", priority: "high" },
          { title: "C", status: "queued" },
        ]),
    );
    const ended = endTurn(running, 1, CANCELLED);
    expect(last(ended)).toEqual({ kind: "notice", id: "n6", status: "idle", title: "Stopped", reason: "cancelled" });
    expect(toolOf(ended, "queued")).toMatchObject({ status: "idle", reported: "idle", note: "Stopped" });
    expect(toolOf(ended, "running")).toMatchObject({ status: "idle", reported: "idle", note: "Stopped" });
    expect(toolOf(ended, "done")).toBe(toolOf(running, "done"));
    expect(toolOf(ended, "failed")).toBe(toolOf(running, "failed"));
    expect(ended.plan).toEqual([
      { title: "A", status: "done" },
      { title: "B", status: "idle", priority: "high" },
      { title: "C", status: "queued" },
    ]);
    expect(ended.turn).toBe("idle");
  });
  it("a report that arrives after the stop replaces the stopped state and clears the note", () => {
    const ended = endTurn(run(createChatState(), turn(1), tool({ toolCallId: "c1", status: "running" })), 1, CANCELLED);
    const late = run(ended, tool({ toolCallId: "c1", status: "done", output: "finished anyway" }));
    expect(toolOf(late, "c1")).toMatchObject({ status: "done", reported: "done", output: "finished anyway" });
    expect(toolOf(late, "c1")).not.toHaveProperty("note");
    // an update without a status does not pretend the tool is alive again
    const quiet = run(ended, tool({ toolCallId: "c1", title: "Renamed" }));
    expect(toolOf(quiet, "c1")).toMatchObject({ status: "idle", note: "Stopped", title: "Renamed" });
    expect(late.turn).toBe("idle");
  });
  it("an unknown stop reason: an idle notice with the agent's own word", () => {
    const running = run(createChatState(), turn(1));
    expect(last(endTurn(running, 1, { kind: "stop", reason: "other", raw: "budget_exhausted" }))).toEqual({
      kind: "notice",
      id: "n2",
      status: "idle",
      title: "Stopped: budget_exhausted",
      reason: "budget_exhausted",
    });
    expect(last(endTurn(running, 1, { kind: "stop", reason: "paused" }))).toMatchObject({
      title: "Stopped: paused",
      reason: "paused",
    });
    // a reason that happens to be a property of every object is still unknown
    expect(last(endTurn(running, 1, { kind: "stop", reason: "constructor" }))).toMatchObject({
      status: "idle",
      title: "Stopped: constructor",
    });
  });
  it("an error: a failed notice with the message, the chat reads failed until the next turn, running work stops", () => {
    const running = run(createChatState(), turn(1), tool({ toolCallId: "c1", status: "running" }), (s) =>
      setPlan(s, [{ title: "B", status: "running" }]),
    );
    const failed = endTurn(running, 1, { kind: "error", message: "Sign-in required", code: -32000, retryable: true });
    expect(last(failed)).toEqual({
      kind: "notice",
      id: "n3",
      status: "failed",
      title: "Sign-in required",
      reason: "error",
      code: -32000,
      retryable: true,
    });
    expect(failed.turn).toBe("failed");
    expect(toolOf(failed, "c1")).toMatchObject({ status: "idle", note: "Stopped" });
    expect(failed.plan).toEqual([{ title: "B", status: "idle" }]);
    expect(last(endTurn(running, 1, { kind: "error", message: "  " }))).toEqual({
      kind: "notice",
      id: "n3",
      status: "failed",
      title: "The turn failed",
      reason: "error",
    });
    expect(run(failed, agent("late text")).turn).toBe("failed");
    expect(run(failed, turn(2)).turn).toBe("running");
    expect(endTurn(run(failed, turn(2)), 2, END).turn).toBe("idle");
  });
  it("an error in one of two turns: still running, and idle once the other ends well", () => {
    const two = run(createChatState(), turn(1), turn(2));
    const one = endTurn(two, 1, { kind: "error", message: "boom" });
    expect(one.turn).toBe("running");
    expect(endTurn(one, 2, END).turn).toBe("idle");
    expect(endTurn(endTurn(two, 2, END), 1, { kind: "error", message: "boom" }).turn).toBe("failed");
  });
  it("a notice never changes the turn status", () => {
    for (const status of STATUSES) {
      expect(addNotice(createChatState(), { status, title: "x" }).turn).toBe("idle");
      expect(addNotice(run(createChatState(), turn(1)), { status, title: "x" }).turn).toBe("running");
    }
    expect(last(addNotice(createChatState(), { status: "blocked", title: "Heads up", detail: "More" }))).toEqual({
      kind: "notice",
      id: "n1",
      status: "blocked",
      title: "Heads up",
      detail: "More",
    });
  });
  it("endTurn never settles a question, whatever the reason", () => {
    const asked = run(createChatState(), turn(1), tool({ toolCallId: "c1" }), (s) =>
      run(s, ask("Run?", { toolId: toolOf(s, "c1").id, turn: 1 })),
    );
    for (const end of [
      END,
      CANCELLED,
      { kind: "stop", reason: "refusal" },
      { kind: "error", message: "x" },
    ] as model.ChatEnd[]) {
      const ended = endTurn(asked, 1, end);
      expect(openQuestions(ended).map((q) => q.title)).toEqual(["Run?"]);
      expect(toolOf(ended, "c1").status).toBe("blocked"); // still blocked by the open question, even when stopped
    }
    const stopped = endTurn(asked, 1, CANCELLED);
    expect(toolOf(settleQuestion(stopped, openQuestions(stopped)[0].id, "cancelled"), "c1")).toMatchObject({
      status: "idle",
      note: "Stopped",
    });
  });
  it("output with no turn in flight is applied and the chat stays idle", () => {
    const state = run(
      createChatState(),
      agent("A background note"),
      tool({ toolCallId: "c1", status: "running" }),
      ask("May I?"),
    );
    expect(shape(state)).toEqual(["agent:A background note", "tool:c1", "question:May I?"]);
    expect(state.turn).toBe("idle");
    expect(state.turns).toEqual([]);
  });
});

describe("a stop the agent did not explain", () => {
  it("with no reason at all reads 'Stopped', never 'undefined'", () => {
    for (const end of [{ kind: "stop" }, { kind: "stop", reason: "" }, { kind: "stop", reason: null, raw: " " }]) {
      const state = run(createChatState(), turn(1), (s) => endTurn(s, 1, end as never));
      expect(last(state)).toEqual({ kind: "notice", id: "n2", status: "idle", title: "Stopped" });
      expect(state).toMatchObject({ turn: "idle", turns: [] });
    }
  });
});

describe("refusal", () => {
  it("ends the chat's work like any last turn: unfinished tools and plan entries stop, and stay marked as dropped", () => {
    const state = run(
      createChatState(),
      turn(1),
      tool({ toolCallId: "c1", status: "running" }),
      tool({ toolCallId: "c2" }),
      (s) => setPlan(s, [{ title: "A", status: "running" }]),
      (s) => endTurn(s, 1, { kind: "stop", reason: "refusal" }),
    );
    expect(toolOf(state, "c1")).toMatchObject({ status: "idle", note: "Stopped", dropped: true });
    expect(toolOf(state, "c2")).toMatchObject({ status: "idle", note: "Stopped", dropped: true });
    expect(state.plan).toEqual([{ title: "A", status: "idle" }]);
  });
  it("drops the turn's prompt and everything the agent said after it; what came before stays", () => {
    const state = run(
      createChatState(),
      turn(1, "first"),
      agent("fine", "a"),
      (s) => endTurn(s, 1, END),
      turn(2, "do something bad"),
      thought("hm", "b"),
      agent("I can't help with that.", "b"),
      tool({ toolCallId: "c1", status: "done" }),
      ask("Really?"),
      (s) => endTurn(s, 2, { kind: "stop", reason: "refusal" }),
    );
    expect(state.items.map((i) => [i.kind, "dropped" in i && i.dropped === true])).toEqual([
      ["message", false],
      ["message", false],
      ["message", true],
      ["thought", true],
      ["message", true],
      ["tool", true],
      ["question", false],
      ["notice", false],
    ]);
    expect(last(state)).toEqual({
      kind: "notice",
      id: "n8",
      status: "failed",
      title: "The agent declined this request",
      reason: "refusal",
    });
    expect(state.turn).toBe("idle"); // a refusal is not a failure of the chat
    expect(state.items[0]).not.toHaveProperty("dropped");
    expect((state.items[4] as ChatMessage).parts).toEqual([t("I can't help with that.")]); // still readable
  });
  it("does not drop the prompt of another turn that was queued meanwhile", () => {
    const state = run(createChatState(), turn(1, "bad"), turn(2, "queued"), agent("No."), (s) =>
      endTurn(s, 1, { kind: "stop", reason: "refusal" }),
    );
    expect(state.items.map((i) => "dropped" in i && i.dropped === true)).toEqual([true, false, true, false]);
    expect(state.turn).toBe("running");
  });
  it("finds the newest prompt with that turn number, and drops nothing when the turn had none", () => {
    const old: ChatMessage = { kind: "message", id: "m1", from: "user", parts: [t("from a previous run")], turn: 1 };
    const restored: ChatState = { ...createChatState(), seq: 1, items: [old] };
    const state = run(restored, turn(1, "new"), agent("No."), (s) =>
      endTurn(s, 1, { kind: "stop", reason: "refusal" }),
    );
    expect(state.items.map((i) => "dropped" in i && i.dropped === true)).toEqual([false, true, true, false]);
    const silent = run(createChatState(), agent("before"), turn(1, ""), agent("No."), (s) =>
      endTurn(s, 1, { kind: "stop", reason: "refusal" }),
    );
    expect(silent.items.some((i) => "dropped" in i)).toBe(false);
  });
});

describe("setPlan", () => {
  it("replaces the whole plan, and null removes it", () => {
    const first = setPlan(createChatState(), [{ title: "A", status: "queued" }]);
    const second = setPlan(first, [
      { title: "A", status: "done" },
      { title: "B", status: "running", priority: "low" },
    ]);
    expect(second.plan).toEqual([
      { title: "A", status: "done" },
      { title: "B", status: "running", priority: "low" },
    ]);
    expect(setPlan(second, null).plan).toBeNull();
    expect(setPlan(second, []).plan).toEqual([]);
    expect(setPlan(first, [{ title: "A", status: "queued", priority: "high" }])).not.toBe(first);
    expect(second.items).toBe(first.items);
  });
});

describe("chatRestore", () => {
  const busy = run(
    createChatState(),
    turn(1),
    thought("thinking"),
    tool({ toolCallId: "running", status: "running" }),
    tool({ toolCallId: "done", status: "done" }),
    (s) => run(s, ask("Edit?", { toolId: toolOf(s, "running").id, turn: 1 })),
    ask("Sign in", { ask: URL_ASK }),
    ask("Old?"),
    (s) => settleQuestion(s, "q6", "awaiting", { type: "accept" }),
    (s) => settleQuestion(s, "q7", "answered", { type: "option", optionId: "allow" }),
    (s) =>
      setPlan(s, [
        { title: "A", status: "running" },
        { title: "B", status: "queued" },
      ]),
    agent("streaming"),
    (s) => ({ ...s, loading: true, title: "Fix the bug", usage: { used: 10, size: 100 } }),
  );

  it("a busy state survives JSON unchanged (it is plain data)", () => {
    expect(liveIds(busy)).toHaveLength(1);
    expect(JSON.parse(JSON.stringify(busy))).toEqual(busy);
  });
  it("leaves nothing that waits on someone who is gone", () => {
    const restored = chatRestore(JSON.parse(JSON.stringify(busy)) as ChatState);
    expect(restored.turn).toBe("idle");
    expect(restored.turns).toEqual([]);
    expect(restored).not.toHaveProperty("loading");
    expect(liveIds(restored)).toEqual([]);
    expect(restored.items[0]).toEqual({ kind: "message", id: "m1", from: "user", parts: [t("go")], turn: 1 });
    expect(openQuestions(restored)).toEqual([]);
    const questions = restored.items.filter((i): i is ChatQuestion => i.kind === "question");
    expect(questions.map((q) => [q.title, q.outcome, q.status])).toEqual([
      ["Edit?", "cancelled", "idle"],
      ["Sign in", "cancelled", "idle"],
      ["Old?", "answered", "done"],
    ]);
    expect(toolOf(restored, "running")).toMatchObject({ status: "idle", reported: "idle", note: "Stopped" });
    expect(toolOf(restored, "done")).toMatchObject({ status: "done" });
    expect(toolOf(restored, "done")).not.toHaveProperty("note");
    expect(restored.plan).toEqual([
      { title: "A", status: "idle" },
      { title: "B", status: "queued" },
    ]);
    expect(restored).toMatchObject({ seq: busy.seq, title: "Fix the bug", usage: { used: 10, size: 100 }, version: 1 });
  });
  it("continues the id sequence, so nothing that is added later collides with what was restored", () => {
    const restored = chatRestore(busy);
    const more = run(restored, agent("new"), ask("New?"));
    const ids = more.items.map((i) => i.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(openQuestions(more).map((q) => q.title)).toEqual(["New?"]);
  });
  it("returns the same object for a state that is already settled, and an empty state for anything else", () => {
    const settled = chatRestore(busy);
    expect(chatRestore(settled)).toBe(settled);
    const empty = createChatState();
    expect(chatRestore(empty)).toBe(empty);
    for (const garbage of [
      null,
      undefined,
      "x",
      3,
      [],
      {},
      { version: 2, items: [] },
      { version: 1 },
      { version: 1, items: "x" },
    ])
      expect(chatRestore(garbage as never)).toEqual(createChatState());
    expect(chatRestore({ ...createChatState(), turn: "failed" }).turn).toBe("idle");
  });
  it("never throws on a damaged state: what is not an item, or repeats an id, is left out", () => {
    const kept = { kind: "message", id: "m7", from: "agent", parts: [t("kept")] };
    const damaged = {
      version: 1,
      items: [null, 5, "x", [], { kind: "tool" }, { kind: "banner", id: "b1" }, kept, { ...kept, parts: [t("again")] }],
      turns: "x",
      plan: "x",
    };
    const restored = chatRestore(damaged as never);
    expect(restored).toEqual({ ...createChatState(), seq: 7, items: [kept] });
  });
  it("puts the counter past every id in use, so a state that lost it cannot produce a duplicate or a NaN id", () => {
    const items = run(createChatState(), agent("one"), ask("Old?"), tool({ toolCallId: "c1", status: "done" })).items;
    for (const seq of [undefined, null, NaN, "9", 1.5, -1, 2, Infinity]) {
      const restored = chatRestore({ ...createChatState(), seq, items } as never);
      expect(restored.seq, String(seq)).toBe(3);
      const more = run(restored, agent("two", "x"), ask("New?"), (s) => addNotice(s, { status: "idle", title: "n" }));
      expect(more.items.map((i) => i.id)).toEqual(["m1", "q2", "t3", "m4", "q5", "n6"]);
    }
    // a counter that is ahead is left alone: ids from before a reset stay retired
    expect(chatRestore({ ...createChatState(), seq: 40, items } as never).seq).toBe(40);
    // ids this model did not generate do not count
    const foreign = [{ kind: "notice", id: "legacy-99999", status: "idle", title: "old" }];
    expect(chatRestore({ ...createChatState(), seq: 0, items: foreign } as never)).toMatchObject({ seq: 0 });
  });
  it("a state without its lists gets empty ones", () => {
    const restored = chatRestore({ version: 1, items: [] } as never);
    expect(restored).toEqual(createChatState());
    expect(run(restored, agent("hi")).items[0].id).toBe("m1");
  });
});

describe("stopWork", () => {
  const working = run(
    createChatState(),
    turn(1),
    tool({ toolCallId: "parent", status: "running" }),
    (s) => run(s, tool({ toolCallId: "child", parentId: toolOf(s, "parent").id })),
    tool({ toolCallId: "done", status: "done" }),
    (s) => run(s, ask("Edit?", { toolId: toolOf(s, "child").id })),
    (s) =>
      setPlan(s, [
        { title: "A", status: "running" },
        { title: "B", status: "queued" },
      ]),
    agent("streaming"),
  );
  it("tools that were waiting on the agent say Stopped, running plan entries stop, nothing is live", () => {
    expect(liveIds(working)).toHaveLength(1);
    const stopped = stopWork(working);
    // the question is not this helper's business: while it is open its tools still read blocked
    expect(toolOf(stopped, "parent")).toMatchObject({ status: "blocked", reported: "idle", note: "Stopped" });
    expect(toolOf(stopped, "child")).toMatchObject({ status: "blocked", reported: "idle", note: "Stopped" });
    expect(toolOf(stopped, "done")).toBe(toolOf(working, "done"));
    expect(stopped.plan).toEqual([
      { title: "A", status: "idle" },
      { title: "B", status: "queued" },
    ]);
    expect(liveIds(stopped)).toEqual([]);
    expect(openQuestions(stopped)).toHaveLength(1);
    expect(stopped).toMatchObject({ turn: "running", turns: [1], seq: working.seq });
    const settled = settleQuestion(stopped, openQuestions(stopped)[0].id, "withdrawn");
    expect(toolOf(settled, "child")).toMatchObject({ status: "idle", note: "Stopped" });
  });
  it("returns the same state when nothing was under way", () => {
    const stopped = stopWork(working);
    expect(stopWork(stopped)).toBe(stopped);
    const quiet = run(createChatState(), agent("hi"), tool({ toolCallId: "c", status: "failed" }));
    expect(stopWork(quiet)).toBe(quiet);
  });
});

describe("selectors", () => {
  it("childrenOf lists what is drawn inside a tool, in order, and nothing else", () => {
    const base = run(createChatState(), tool({ toolCallId: "task" }));
    const parent = toolOf(base, "task").id;
    const state = run(
      base,
      agent("top"),
      thought("sub thought", null, parent),
      tool({ toolCallId: "child", parentId: parent }),
      agent("sub text", null, parent),
      ask("Q?", { toolId: parent }),
    );
    expect(childrenOf(state.items, parent).map((i) => i.kind)).toEqual(["thought", "tool", "message"]);
    expect(childrenOf(state.items, "t404")).toEqual([]);
  });
});

/* ── a long random walk: the invariants hold after every step ── */

function check(state: ChatState, context: string): void {
  const ids = state.items.map((i) => i.id);
  expect(new Set(ids).size, `${context}: unique ids`).toBe(ids.length);
  const live = liveIds(state);
  expect(live.length, `${context}: at most one live`).toBeLessThanOrEqual(1);
  if (state.turns.length === 0) expect(live, `${context}: nothing live without a turn`).toEqual([]);
  expect(state.turn === "running", `${context}: running iff a turn is in flight`).toBe(state.turns.length > 0);
  const tools = new Map(state.items.filter((i): i is ChatTool => i.kind === "tool").map((i) => [i.id, i]));
  const blocked = new Set<string>();
  for (const question of openQuestions(state))
    for (
      let id = question.toolId, n = 0;
      id !== undefined && tools.has(id) && n < 50;
      id = tools.get(id)?.parentId, n++
    )
      blocked.add(id);
  for (const item of tools.values())
    expect(item.status, `${context}: ${item.id} status`).toBe(blocked.has(item.id) ? "blocked" : item.reported);
  for (const item of state.items) {
    if (item.kind === "question")
      expect(item.status, `${context}: ${item.id}`).toBe(QUESTION_STATUS[item.outcome ?? "open"]);
    if (item.kind === "message" && item.from === "user")
      expect(item.live, `${context}: user never live`).toBeUndefined();
    for (const value of Object.values(item)) expect(value, `${context}: no undefined fields`).not.toBeUndefined();
  }
  expect(JSON.parse(JSON.stringify(state)), `${context}: plain JSON`).toEqual(state);
}

describe("a random walk through every helper keeps the invariants", () => {
  it("40 walks of 120 steps", () => {
    const ends: model.ChatEnd[] = [
      END,
      CANCELLED,
      { kind: "stop", reason: "refusal" },
      { kind: "stop", reason: "max_tokens" },
      { kind: "error", message: "x" },
      { kind: "stop", reason: "weird" },
    ];
    const outcomes = ["answered", "declined", "cancelled", "withdrawn", "awaiting"] as const;
    for (let walk = 0; walk < 40; walk++) {
      const random = prng(walk + 1);
      const pick = <T>(list: readonly T[]): T => list[Math.floor(random() * list.length)];
      let state = createChatState();
      let turns = 0;
      const log: string[] = [];
      for (let step = 0; step < 120; step++) {
        const toolIds = state.items.filter((i) => i.kind === "tool").map((i) => i.id);
        const parentId = random() < 0.3 && toolIds.length > 0 ? pick(toolIds) : undefined;
        const before = state;
        const roll = Math.floor(random() * 12);
        log.push(String(roll));
        if (roll <= 2)
          state = appendChunk(state, pick(["agent", "agent", "thought", "user"] as const), t(pick(["a", "b ", ""])), {
            messageId: pick([undefined, null, "A", "B"]),
            parentId,
          });
        else if (roll === 3)
          state = appendChunk(
            state,
            pick(["agent", "thought"] as const),
            { type: "other", label: "Audio" },
            { parentId },
          );
        else if (roll <= 5)
          state = upsertTool(state, {
            toolCallId: `c${Math.floor(random() * 6)}`,
            status: pick([undefined, null, ...STATUSES]),
            title: pick([undefined, "T"]),
            parentId,
          });
        else if (roll === 6)
          state = openQuestion(state, {
            title: "Q",
            ask: pick([ALLOW, URL_ASK, FORM]),
            toolId: random() < 0.6 ? parentId : undefined,
            turn: state.turns[0],
          });
        else if (roll === 7) {
          const questions = state.items.filter((i) => i.kind === "question");
          if (questions.length > 0) state = settleQuestion(state, pick(questions).id, pick(outcomes));
        } else if (roll === 8) state = startTurn(state, ++turns, random() < 0.8 ? [t("go")] : []);
        else if (roll === 9)
          state = endTurn(state, random() < 0.8 && state.turns.length > 0 ? pick(state.turns) : 99, pick(ends));
        else if (roll === 10) state = setPlan(state, pick([null, [], [{ title: "A", status: pick(STATUSES) }]]));
        else state = random() < 0.5 ? addNotice(state, { status: pick(STATUSES), title: "N" }) : chatRestore(state);
        const context = `walk ${walk} step ${step} (${log.join(",")})`;
        check(state, context);
        expect(state.seq, `${context}: the counter only grows`).toBeGreaterThanOrEqual(before.seq);
        // items are never removed or reordered
        expect(
          state.items.slice(0, before.items.length).map((i) => i.id),
          context,
        ).toEqual(before.items.map((i) => i.id));
      }
    }
  }, 30_000);
});

/* ── whole messages, for an app with no stream ── */

describe("upsertMessage", () => {
  const said = (messageId: string, text: string, from: model.ChatChunkKind = "agent") => ({ messageId, from, text });

  it("adds a whole message with an id of its own, and keeps yours beside it", () => {
    let state = upsertMessage(createChatState(), said("w-1", "Fix the login test", "user"));
    state = upsertMessage(state, said("w-2", "Looking at it."));
    state = upsertMessage(state, said("w-3", "The fixture is stale.", "thought"));
    expect(shape(state)).toEqual(["user:Fix the login test", "agent:Looking at it.", "thought:The fixture is stale."]);
    expect(state.items.map((item) => item.id)).toEqual(["m1", "m2", "th3"]);
    expect(state.items.map((item) => (item as ChatMessage | ChatThought).messageId)).toEqual(["w-1", "w-2", "w-3"]);
    expect(state.seq).toBe(3);
    // nothing in flight: nothing is live, local, or anyone's turn
    expect(state.items.every((item) => !("live" in item) && !("local" in item) && !("turn" in item))).toBe(true);
    check(state, "three messages");
  });

  it("takes parts as well as text: an image beside the words, a thought keeping only the words", () => {
    const image: ChatPart = { type: "image", src: "https://example.com/a.png", alt: "Diagram" };
    let state = upsertMessage(createChatState(), {
      messageId: "a",
      from: "agent",
      parts: [t("See "), t("this"), image],
    });
    expect((last(state) as ChatMessage).parts).toEqual([t("See this"), image]);
    // parts win over text when both are there
    state = upsertMessage(state, {
      messageId: "b",
      from: "thought",
      text: "ignored",
      parts: [t("Hm, "), image, t("ok")],
    });
    expect(last(state)).toMatchObject({ kind: "thought", text: "Hm, ok" });
  });

  it("replaces a message with the same id where it stands: text that grew, and text that was edited", () => {
    const first = upsertMessages(createChatState(), [said("u", "Go", "user"), said("a", "Work"), said("n", "Note")]);
    const grown = upsertMessage(first, said("a", "Working on it"));
    expect(shape(grown)).toEqual(["user:Go", "agent:Working on it", "agent:Note"]);
    expect(grown.items[1].id).toBe(first.items[1].id);
    expect(grown.seq).toBe(first.seq);
    // what did not change is the very object it was
    expect(grown.items[0]).toBe(first.items[0]);
    expect(grown.items[2]).toBe(first.items[2]);
    const edited = upsertMessage(grown, said("a", "Done"));
    expect(shape(edited)).toEqual(["user:Go", "agent:Done", "agent:Note"]);
    expect(edited.items[1].id).toBe(first.items[1].id);
    check(edited, "edited");
  });

  it("gives back the same state when nothing changes", () => {
    const state = upsertMessages(createChatState(), [
      said("u", "Go", "user"),
      said("a", "Hi"),
      said("t", "Hm", "thought"),
    ]);
    // the same messages again, as new objects
    expect(upsertMessage(state, said("a", "Hi"))).toBe(state);
    expect(upsertMessage(state, { messageId: "a", from: "agent", parts: [t("H"), t("i")] })).toBe(state);
    expect(upsertMessage(state, said("t", "Hm", "thought"))).toBe(state);
    expect(upsertMessages(state, [said("u", "Go", "user"), said("a", "Hi"), said("t", "Hm", "thought")])).toBe(state);
    // a new message with nothing in it
    expect(upsertMessage(state, said("x", ""))).toBe(state);
    expect(upsertMessage(state, { messageId: "x", from: "thought", parts: [{ type: "other", label: "Audio" }] })).toBe(
      state,
    );
    // what is not a message
    for (const junk of [
      said("", "Hi"),
      said("   ", "Hi"),
      { messageId: "z", from: "system", text: "Hi" },
      { from: "agent", text: "Hi" },
      null,
    ])
      expect(upsertMessage(state, junk as unknown as model.ChatMessageInput)).toBe(state);
    expect(upsertMessages(state, null as unknown as model.ChatMessageInput[])).toBe(state);
  });

  it("keeps a thought and the answer after it apart, though they share an id", () => {
    let state = upsertMessage(createChatState(), said("r1", "Thinking", "thought"));
    state = upsertMessage(state, said("r1", "Answer"));
    state = upsertMessage(state, said("r1", "Thinking more", "thought"));
    expect(shape(state)).toEqual(["thought:Thinking more", "agent:Answer"]);
  });

  it("confirms the reader's own copy of what they sent instead of adding it twice", () => {
    let state = startTurn(createChatState(), 1, [t("Fix "), t("it")]);
    const local = last(state);
    state = upsertMessage(state, said("w-7", "Fix it", "user"));
    expect(shape(state)).toEqual(["user:Fix it"]);
    expect(last(state)).toEqual({ ...local, messageId: "w-7" });
    // the reply, then the turn ends: the copy is the reader's message like any other
    state = upsertMessage(state, said("w-8", "Fixed."));
    state = endTurn(state, 1, END);
    expect(last(state)).toMatchObject({ messageId: "w-8" });
    expect(state.items[0]).toEqual({
      kind: "message",
      id: local.id,
      from: "user",
      parts: [t("Fix it")],
      messageId: "w-7",
      turn: 1,
    });
    // polled again: nothing to do
    expect(upsertMessages(state, [said("w-7", "Fix it", "user"), said("w-8", "Fixed.")])).toBe(state);
    // only a local copy with the same words and no id of its own is confirmed: the oldest one
    let two = startTurn(createChatState(), 1, [t("Again")]);
    two = startTurn(two, 2, [t("Again")]);
    two = upsertMessage(two, said("x", "Other words", "user"));
    two = upsertMessage(two, said("y", "Again", "user"));
    expect(shape(two)).toEqual(["user:Again", "user:Again", "user:Other words"]);
    expect(two.items.map((item) => (item as ChatMessage).messageId)).toEqual(["y", undefined, "x"]);
    check(two, "two prompts");
  });

  it("makes the message it writes the one live item while a turn is in flight, as streamed text is", () => {
    let state = startTurn(createChatState(), 1, [t("Go")]);
    state = upsertMessage(state, said("a", "One"));
    expect(liveIds(state)).toEqual([last(state).id]);
    state = upsertMessage(state, said("b", "Two"));
    const [, one, two] = state.items;
    expect(liveIds(state)).toEqual([two.id]);
    // an unchanged message polled again does not take it back
    expect(upsertMessage(state, said("a", "One"))).toBe(state);
    // a message that changes does
    state = upsertMessage(state, said("a", "One, edited"));
    expect(liveIds(state)).toEqual([one.id]);
    check(state, "live");
    state = endTurn(state, 1, END);
    expect(liveIds(state)).toEqual([]);
    // outside a turn nothing is live, and a live message written to outside one is live no more
    const after = upsertMessage(state, said("a", "One, edited again"));
    expect(liveIds(after)).toEqual([]);
    check(after, "after the turn");
  });

  it("continues the transcript when the agent's words change, and not when the reader's begin differently", () => {
    const state = upsertMessages(createChatState(), [said("u", "Fix the test", "user"), said("a", "On it")]);
    expect(chatContinues(state.items, upsertMessage(state, said("a", "Done, in fact")).items)).toBe(true);
    expect(chatContinues(state.items, upsertMessage(state, said("u", "Fix the test now", "user")).items)).toBe(true);
    expect(chatContinues(state.items, upsertMessage(state, said("u", "Fix the build", "user")).items)).toBe(false);
  });

  it("leaves a state that needs nothing to be shown again", () => {
    let state = startTurn(createChatState(), 1, [t("Go")]);
    state = upsertMessages(state, [said("u", "Go", "user"), said("a", "Done")]);
    state = endTurn(state, 1, END);
    expect(chatRestore(state)).toBe(state);
  });
});

describe("upsertMessages", () => {
  const random = prng(7);
  const pick = <T>(list: readonly T[]): T => list[Math.floor(random() * list.length)];
  /** A backend's list as it is polled: messages that arrive, grow and are sometimes edited. */
  function history(length: number): model.ChatMessageInput[][] {
    const polls: model.ChatMessageInput[][] = [];
    let list: model.ChatMessageInput[] = [];
    for (let step = 0; step < length; step++) {
      const roll = random();
      if (roll < 0.4 || list.length === 0)
        list = [
          ...list,
          {
            messageId: `w${list.length}`,
            from: pick(["user", "agent", "thought"] as const),
            text: pick(["a", "b", "c d"]),
          },
        ];
      else {
        const at = Math.floor(random() * list.length);
        const message = list[at];
        list = list.map((m, i) => (i === at ? { ...message, text: roll < 0.8 ? `${message.text}+` : "edited" } : m));
      }
      polls.push(list);
    }
    return polls;
  }

  it("gives the same state whether the messages arrive one at a time or all at once", () => {
    for (let walk = 0; walk < 20; walk++) {
      const polls = history(30);
      const final = polls[polls.length - 1];
      const before = random() < 0.5 ? createChatState() : startTurn(createChatState(), 1, []);
      const together = upsertMessages(before, final);
      const oneByOne = final.reduce((state, message) => upsertMessage(state, message), before);
      // polled thirty times, the whole list each time
      const polled = polls.reduce((state, list) => upsertMessages(state, list), before);
      expect(oneByOne, `walk ${walk}`).toEqual(together);
      expect(shape(polled), `walk ${walk}`).toEqual(shape(together));
      expect(upsertMessages(polled, final), `walk ${walk}: the same list again`).toBe(polled);
      check(polled, `walk ${walk}`);
    }
  });

  it("keeps what slid out of a list that is only the last few messages", () => {
    const all = ["a", "b", "c", "d", "e"].map((id) => ({ messageId: id, from: "agent" as const, text: id }));
    let state = createChatState();
    for (let end = 2; end <= all.length; end++) state = upsertMessages(state, all.slice(end - 2, end));
    expect(shape(state)).toEqual(["agent:a", "agent:b", "agent:c", "agent:d", "agent:e"]);
    expect(state).toEqual(upsertMessages(createChatState(), all));
  });
});
