// createChat(): the store and, above all, the life of a question. The invariant under test everywhere:
// a question is open in the state if and only if the promise `ask` returned is still pending.
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  addNotice,
  appendChunk,
  chatRestore,
  createChatState,
  findTool,
  openQuestion,
  openQuestions,
  settleQuestion,
  startTurn,
  upsertTool,
  type ChatAnswer,
  type ChatAsk,
  type ChatQuestion,
  type ChatState,
  type ChatTool,
} from "../src/core/chat/chat-model";
import {
  createChat,
  type ChatAbortSignal,
  type ChatAskResult,
  type ChatAsked,
  type ChatStore,
} from "../src/core/chat/chat-store";

const ALLOW: ChatAsk = {
  type: "options",
  options: [
    { id: "allow", label: "Allow", intent: "allow" },
    { id: "reject", label: "Reject", intent: "reject" },
  ],
};
const FORM: ChatAsk = {
  type: "form",
  fields: [
    {
      type: "select",
      key: "lib",
      label: "Library",
      required: false,
      options: [{ value: "dayjs", label: "dayjs" }],
      other: { key: "lib_custom", label: "Other" },
    },
    { type: "boolean", key: "dry", label: "Dry run", required: false },
  ],
};
const PAGE: ChatAsk = { type: "url", url: "https://example.com/authorize?state=abc", host: "example.com" };
const UNSUPPORTED: ChatAsk = { type: "unsupported", reason: "This kind of question cannot be shown here" };
const END = { kind: "stop", reason: "end_turn" } as const;
const CANCELLED = { kind: "stop", reason: "cancelled" } as const;
const text = (value: string) => [{ type: "text" as const, text: value }];

/** Lets every promise callback that is due run. */
const flush = async () => {
  await Promise.resolve();
  await Promise.resolve();
};

interface Tracked {
  id: string;
  done: boolean;
  times: number;
  result?: ChatAskResult;
  failed: boolean;
}
function track(asked: ChatAsked): Tracked {
  const tracked: Tracked = { id: asked.id, done: false, times: 0, failed: false };
  asked.then(
    (result) => {
      tracked.done = true;
      tracked.times++;
      tracked.result = result;
    },
    () => {
      tracked.failed = true;
    },
  );
  return tracked;
}
const question = (chat: ChatStore, id: string) =>
  chat.get().items.find((item): item is ChatQuestion => item.kind === "question" && item.id === id) as ChatQuestion;
const notices = (chat: ChatStore) => chat.get().items.filter((item) => item.kind === "notice");
/** Counts notifications and checks that each one brings a new state object. */
function watch(chat: ChatStore) {
  const seen: ChatState[] = [];
  const off = chat.subscribe((state) => {
    expect(state).toBe(chat.get());
    expect(seen).not.toContain(state);
    seen.push(state);
  });
  return { seen, off };
}

afterEach(() => vi.restoreAllMocks());

describe("get, subscribe, update", () => {
  it("get returns the same object until something changes; listeners hear every change, synchronously, once", () => {
    const chat = createChat();
    const first = chat.get();
    expect(first).toEqual(createChatState());
    expect(chat.get()).toBe(first);
    const { seen } = watch(chat);
    chat.update((state) => state);
    expect(seen).toHaveLength(0);
    expect(chat.get()).toBe(first);
    chat.update((state) => appendChunk(state, "agent", { type: "text", text: "hi" }));
    expect(seen).toHaveLength(1);
    expect(seen[0]).toBe(chat.get());
    expect(chat.get()).not.toBe(first);
    chat.update((state) => appendChunk(state, "agent", { type: "text", text: "" })); // changes nothing
    expect(seen).toHaveLength(1);
  });
  it("unsubscribe stops the calls, and each subscription is its own even for one function", () => {
    const chat = createChat();
    const listener = vi.fn();
    const offA = chat.subscribe(listener);
    const offB = chat.subscribe(listener);
    chat.startTurn(text("one"));
    expect(listener).toHaveBeenCalledTimes(2);
    offA();
    offA(); // twice is harmless
    chat.startTurn(text("two"));
    expect(listener).toHaveBeenCalledTimes(3);
    offB();
    chat.startTurn(text("three"));
    expect(listener).toHaveBeenCalledTimes(3);
  });
  it("a listener that throws does not stop the others, does not break the caller, and is reported", () => {
    const reported = vi.spyOn(console, "error").mockImplementation(() => {});
    const chat = createChat();
    const boom = new Error("listener broke");
    const after = vi.fn();
    chat.subscribe(() => {
      throw boom;
    });
    chat.subscribe(after);
    const asked = chat.ask({ title: "Run?", ask: ALLOW });
    expect(after).toHaveBeenCalledTimes(1);
    expect(asked.id).toBe("q1");
    expect(chat.answer("q1", { type: "option", optionId: "allow" })).toBe(true);
    expect(after).toHaveBeenCalledTimes(2);
    expect(reported).toHaveBeenCalledTimes(2);
    expect(reported).toHaveBeenCalledWith(boom);
  });
  it("subscribing or unsubscribing during a notification is safe: the walk in progress uses the list it started with", () => {
    const chat = createChat();
    const late = vi.fn();
    const removed = vi.fn();
    let offRemoved = () => {};
    const off = chat.subscribe(() => {
      chat.subscribe(late);
      offRemoved();
      off();
    });
    offRemoved = chat.subscribe(removed);
    chat.startTurn(text("one"));
    expect(late).not.toHaveBeenCalled(); // joined too late for this change
    expect(removed).not.toHaveBeenCalled(); // left before its turn came
    chat.startTurn(text("two"));
    expect(late).toHaveBeenCalledTimes(1);
    expect(removed).not.toHaveBeenCalled();
  });
  it("a listener may change the store; everyone ends up with the latest state", () => {
    const chat = createChat();
    const states: ChatState[] = [];
    chat.subscribe((state) => {
      if (state.items.length === 1) chat.update((s) => addNotice(s, { status: "idle", title: "from a listener" }));
    });
    chat.subscribe((state) => states.push(state));
    chat.startTurn(text("go"));
    expect(chat.get().items).toHaveLength(2);
    expect(states[states.length - 1]).toBe(chat.get());
  });
  it("a listener that changes the store is not re-entered, and nobody is told about one state twice", () => {
    const chat = createChat();
    let depth = 0;
    let deepest = 0;
    const first: number[] = [];
    chat.subscribe((state) => {
      deepest = Math.max(deepest, ++depth);
      first.push(state.items.length);
      if (state.items.length < 3) chat.update((s) => addNotice(s, { status: "idle", title: "from a listener" }));
      depth--;
    });
    const { seen } = watch(chat); // fails on a repeated state, and on a state that is not the current one
    chat.startTurn(text("go"));
    expect(deepest).toBe(1);
    expect(first).toEqual([1, 2, 3]);
    expect(chat.get().items).toHaveLength(3);
    expect(seen[seen.length - 1]).toBe(chat.get());
    expect(seen.length).toBeGreaterThanOrEqual(1);
  });
  it("a listener may answer the question whose arrival it is being told about: settled once, everyone agrees", async () => {
    const chat = createChat();
    const before = vi.fn();
    chat.subscribe(before);
    chat.subscribe((state) => {
      const open = openQuestions(state)[0];
      if (open) expect(chat.answer(open.id, { type: "option", optionId: "allow" })).toBe(true);
    });
    const { seen } = watch(chat);
    const tracked = track(chat.ask({ title: "Run?", ask: ALLOW }));
    await flush();
    expect(tracked).toMatchObject({ times: 1, result: { type: "option", optionId: "allow" } });
    expect(question(chat, tracked.id).outcome).toBe("answered");
    expect(before).toHaveBeenCalledTimes(2); // it was told of the open question, then of the answer
    expect(seen).toEqual([chat.get()]); // a later listener only ever sees the newest state
  });
  it("a subscription made during a notification hears of what changes after it, not of the state it was born into", () => {
    const chat = createChat();
    const late = vi.fn();
    let joined = false;
    chat.subscribe((state) => {
      if (joined) return;
      joined = true;
      chat.update((s) => addNotice(s, { status: "idle", title: `after ${state.items.length}` }));
      chat.subscribe(late); // the notice is already in the state it sees from get()
    });
    chat.startTurn(text("go"));
    expect(chat.get().items).toHaveLength(2);
    expect(late).not.toHaveBeenCalled();
    chat.startTurn(text("again"));
    expect(late).toHaveBeenCalledTimes(1);
    expect(late).toHaveBeenCalledWith(chat.get());
  });
  it("every method is a closure: it works detached", () => {
    const { ask, answer, get, startTurn, endTurn, stop, close, reset, update, complete, dismiss, withdraw, subscribe } =
      createChat();
    const turn = startTurn(text("go"));
    const asked = ask({ title: "Run?", ask: ALLOW });
    expect(answer(asked.id, { type: "option", optionId: "allow" })).toBe(true);
    update((state) => state);
    expect(complete("q0")).toBe(false);
    expect(dismiss("q0")).toBe(false);
    expect(withdraw("q0")).toBe(false);
    subscribe(() => {})();
    stop();
    endTurn(turn, END);
    close();
    reset();
    expect(get().items).toEqual([]);
  });
});

describe("ask", () => {
  it("opens a blocked question with a generated id, the last item, and returns a pending promise that carries the id", async () => {
    const chat = createChat();
    const { seen } = watch(chat);
    const asked = chat.ask({ title: "Run npm test?", detail: "In ./app", ask: ALLOW });
    const tracked = track(asked);
    expect(asked).toBeInstanceOf(Promise);
    expect(asked.id).toBe("q1");
    expect(seen).toHaveLength(1);
    expect(chat.get().items).toEqual([
      { kind: "question", id: "q1", title: "Run npm test?", detail: "In ./app", ask: ALLOW, status: "blocked" },
    ]);
    await flush();
    expect(tracked.done).toBe(false);
  });
  it("records the turn in flight when it opened: the oldest one, none, or what the caller says", () => {
    const chat = createChat();
    expect(question(chat, chat.ask({ title: "Before", ask: ALLOW }).id)).not.toHaveProperty("turn");
    const first = chat.startTurn(text("one"));
    const second = chat.startTurn(text("two"));
    expect(question(chat, chat.ask({ title: "During", ask: ALLOW }).id).turn).toBe(first);
    expect(question(chat, chat.ask({ title: "Mine", ask: ALLOW }, { turn: second }).id).turn).toBe(second);
    expect(question(chat, chat.ask({ title: "In the input", ask: ALLOW, turn: second }).id).turn).toBe(second);
    expect(question(chat, chat.ask({ title: "Outside", ask: ALLOW }, { turn: null }).id)).not.toHaveProperty("turn");
    chat.endTurn(first, END);
    expect(question(chat, chat.ask({ title: "Later", ask: ALLOW }).id).turn).toBe(second);
  });
  it("two questions that look the same are two questions; the second is answerable after the first is settled", async () => {
    const chat = createChat();
    const a = track(chat.ask({ title: "Run?", ask: ALLOW }));
    expect(chat.answer(a.id, { type: "option", optionId: "allow" })).toBe(true);
    const b = track(chat.ask({ title: "Run?", ask: ALLOW }));
    expect(b.id).not.toBe(a.id);
    expect(chat.get().items.map((item) => item.id)).toEqual([a.id, b.id]);
    expect(chat.answer(b.id, { type: "option", optionId: "reject" })).toBe(true);
    await flush();
    expect(a.result).toEqual({ type: "option", optionId: "allow" });
    expect(b.result).toEqual({ type: "option", optionId: "reject" });
  });
  it("two questions open at once are answered independently, in any order", async () => {
    const chat = createChat();
    const a = track(chat.ask({ title: "Run?", ask: ALLOW }));
    const b = track(chat.ask({ title: "Run?", ask: ALLOW }));
    expect(openQuestions(chat.get()).map((q) => q.id)).toEqual([a.id, b.id]);
    expect(chat.answer(b.id, { type: "option", optionId: "reject" })).toBe(true);
    await flush();
    expect(a.done).toBe(false);
    expect(b.result).toEqual({ type: "option", optionId: "reject" });
    expect(openQuestions(chat.get()).map((q) => q.id)).toEqual([a.id]);
    expect(chat.answer(a.id, { type: "option", optionId: "allow" })).toBe(true);
    await flush();
    expect(a.result).toEqual({ type: "option", optionId: "allow" });
  });
  it("blocks the tool it names, and unblocks it when answered", () => {
    const chat = createChat();
    chat.update((state) => upsertTool(state, { toolCallId: "c1", status: "queued" }));
    const tool = () => findTool(chat.get(), "c1") as ChatTool;
    const asked = chat.ask({ title: "Edit?", ask: ALLOW, toolId: tool().id });
    expect(tool().status).toBe("blocked");
    chat.answer(asked.id, { type: "option", optionId: "allow" });
    expect(tool().status).toBe("queued");
  });
});

describe("answer", () => {
  const cases: [string, ChatAsk, ChatAnswer, string, string | undefined][] = [
    ["an option", ALLOW, { type: "option", optionId: "reject" }, "answered", "Reject"],
    ["dismissing options", ALLOW, { type: "cancel" }, "cancelled", undefined],
    [
      "a form",
      FORM,
      { type: "form", values: { lib_custom: "luxon", dry: true } },
      "answered",
      "Library: luxon; Dry run: Yes",
    ],
    ["an empty form", FORM, { type: "form", values: {} }, "answered", undefined],
    ["declining a form", FORM, { type: "decline" }, "declined", undefined],
    ["cancelling a form", FORM, { type: "cancel" }, "cancelled", undefined],
    ["agreeing to open a page", PAGE, { type: "accept" }, "awaiting", "example.com"],
    ["declining a page", PAGE, { type: "decline" }, "declined", undefined],
    ["cancelling a page", PAGE, { type: "cancel" }, "cancelled", undefined],
    ["dismissing what cannot be shown", UNSUPPORTED, { type: "cancel" }, "cancelled", undefined],
  ];
  for (const [name, askOf, given, outcome, label] of cases)
    it(`${name}: the promise resolves with exactly that answer and the record says ${outcome}`, async () => {
      const chat = createChat();
      const tracked = track(chat.ask({ title: "Q", ask: askOf }));
      const { seen } = watch(chat);
      expect(chat.answer(tracked.id, given)).toBe(true);
      expect(seen).toHaveLength(1);
      await flush();
      expect(tracked).toMatchObject({ done: true, times: 1, failed: false });
      expect(tracked.result).toEqual(given);
      const record = question(chat, tracked.id);
      expect(record.outcome).toBe(outcome);
      expect(record.answer).toEqual(given);
      expect(record.answerLabel).toBe(label);
      expect(openQuestions(chat.get())).toEqual([]);
    });

  const refused: [string, ChatAsk, unknown][] = [
    ["an option that was not offered", ALLOW, { type: "option", optionId: "always" }],
    ["a form answer for an options question", ALLOW, { type: "form", values: {} }],
    ["declining an options question", ALLOW, { type: "decline" }],
    ["accepting an options question", ALLOW, { type: "accept" }],
    ["an option for a form", FORM, { type: "option", optionId: "allow" }],
    ["values that do not fit the form", FORM, { type: "form", values: { lib: "ghost" } }],
    ["a key the form does not have", FORM, { type: "form", values: { extra: "x" } }],
    ["accepting a form", FORM, { type: "accept" }],
    ["a form answer for a page", PAGE, { type: "form", values: {} }],
    ["declining what cannot be shown", UNSUPPORTED, { type: "decline" }],
    ["accepting what cannot be shown", UNSUPPORTED, { type: "accept" }],
    ["nothing at all", ALLOW, undefined],
    ["a string", ALLOW, "allow"],
  ];
  for (const [name, askOf, given] of refused)
    it(`${name} is ignored: false, no change, no notification, and the question can still be answered`, async () => {
      const chat = createChat();
      const tracked = track(chat.ask({ title: "Q", ask: askOf }));
      const before = chat.get();
      const { seen } = watch(chat);
      expect(chat.answer(tracked.id, given as ChatAnswer)).toBe(false);
      expect(chat.get()).toBe(before);
      expect(seen).toHaveLength(0);
      await flush();
      expect(tracked.done).toBe(false);
      expect(chat.answer(tracked.id, { type: "cancel" })).toBe(true);
      await flush();
      expect(tracked.result).toEqual({ type: "cancel" });
    });

  it("keeps its own copy of the answer: changing the object afterwards changes neither the record nor the result", async () => {
    const chat = createChat();
    const pick: ChatAsk = {
      type: "form",
      fields: [
        {
          type: "multiselect",
          key: "targets",
          label: "Targets",
          required: false,
          options: [
            { value: "web", label: "Web" },
            { value: "ios", label: "iOS" },
          ],
        },
        { type: "text", key: "__proto__", label: "Odd", required: false },
      ],
    };
    const tracked = track(chat.ask({ title: "Which?", ask: pick }));
    const values = JSON.parse('{"targets":["web"],"__proto__":"kept"}') as Record<string, string | string[]>;
    const given = { type: "form", values, event: () => {} } as ChatAnswer;
    expect(chat.answer(tracked.id, given)).toBe(true);
    (values.targets as string[]).push("ios");
    values.extra = "added later";
    const option = track(chat.ask({ title: "Run?", ask: ALLOW }));
    const choice = { type: "option", optionId: "allow", extra: 1 } as ChatAnswer & { optionId: string };
    expect(chat.answer(option.id, choice)).toBe(true);
    choice.optionId = "reject";
    await flush();
    const expected = '{"type":"form","values":{"targets":["web"],"__proto__":"kept"}}';
    expect(JSON.stringify(tracked.result)).toBe(expected);
    expect(JSON.stringify(question(chat, tracked.id).answer)).toBe(expected);
    expect(option.result).toEqual({ type: "option", optionId: "allow" });
    expect(question(chat, option.id).answer).toEqual({ type: "option", optionId: "allow" });
    expect(JSON.parse(JSON.stringify(chat.get()))).toEqual(chat.get()); // still plain data
  });
  it("the first settlement wins: a second answer, and an answer for an unknown id, do nothing", async () => {
    const chat = createChat();
    const tracked = track(chat.ask({ title: "Q", ask: ALLOW }));
    expect(chat.answer(tracked.id, { type: "option", optionId: "allow" })).toBe(true);
    const after = chat.get();
    expect(chat.answer(tracked.id, { type: "option", optionId: "reject" })).toBe(false);
    expect(chat.answer(tracked.id, { type: "cancel" })).toBe(false);
    expect(chat.answer("q99", { type: "cancel" })).toBe(false);
    expect(chat.answer("m1", { type: "cancel" })).toBe(false);
    expect(chat.get()).toBe(after);
    await flush();
    expect(tracked.times).toBe(1);
    expect(tracked.result).toEqual({ type: "option", optionId: "allow" });
    expect(question(chat, tracked.id).answerLabel).toBe("Allow");
  });
});

describe("a page (URL question)", () => {
  const open = () => {
    const chat = createChat();
    const tracked = track(chat.ask({ title: "Sign in", ask: PAGE }));
    return { chat, tracked };
  };
  it("accept: the asker gets its answer now, the record waits for the page and is no longer open", async () => {
    const { chat, tracked } = open();
    expect(chat.answer(tracked.id, { type: "accept" })).toBe(true);
    await flush();
    expect(tracked.result).toEqual({ type: "accept" });
    expect(question(chat, tracked.id)).toMatchObject({
      outcome: "awaiting",
      status: "queued",
      answerLabel: "example.com",
    });
    expect(openQuestions(chat.get())).toEqual([]);
    // "Open again" reports accept once more: nothing to do
    const awaiting = chat.get();
    expect(chat.answer(tracked.id, { type: "accept" })).toBe(false);
    expect(chat.answer(tracked.id, { type: "decline" })).toBe(false);
    expect(chat.get()).toBe(awaiting);
  });
  it("complete after accept: answered, saying only that the page reported it is finished", async () => {
    const { chat, tracked } = open();
    chat.answer(tracked.id, { type: "accept" });
    expect(chat.complete(tracked.id)).toBe(true);
    expect(question(chat, tracked.id)).toMatchObject({
      outcome: "answered",
      status: "done",
      answerLabel: "The page reported it is finished",
      answer: { type: "accept" },
    });
    expect(chat.complete(tracked.id)).toBe(false);
    expect(chat.dismiss(tracked.id)).toBe(false);
    await flush();
    expect(tracked.times).toBe(1);
  });
  it("complete BEFORE the reader answered: the asker gets accept and the record is answered", async () => {
    const { chat, tracked } = open();
    expect(chat.complete(tracked.id)).toBe(true);
    await flush();
    expect(tracked).toMatchObject({ done: true, times: 1 });
    expect(tracked.result).toEqual({ type: "accept" });
    expect(question(chat, tracked.id)).toMatchObject({
      outcome: "answered",
      answerLabel: "The page reported it is finished",
    });
    expect(chat.answer(tracked.id, { type: "accept" })).toBe(false);
    expect(chat.answer(tracked.id, { type: "cancel" })).toBe(false);
  });
  it("dismiss, or the card's cancel, ends an awaited page without a claim; neither touches an open question", async () => {
    const a = open();
    expect(a.chat.dismiss(a.tracked.id)).toBe(false); // still open: that takes an answer
    a.chat.answer(a.tracked.id, { type: "accept" });
    expect(a.chat.dismiss(a.tracked.id)).toBe(true);
    expect(question(a.chat, a.tracked.id)).toMatchObject({ outcome: "cancelled", status: "idle" });
    expect(a.chat.complete(a.tracked.id)).toBe(false);
    const b = open();
    b.chat.answer(b.tracked.id, { type: "accept" });
    expect(b.chat.answer(b.tracked.id, { type: "cancel" })).toBe(true);
    expect(question(b.chat, b.tracked.id).outcome).toBe("cancelled");
    await flush();
    expect(a.tracked.times).toBe(1);
    expect(b.tracked.result).toEqual({ type: "accept" });
  });
  it("complete means nothing for an unknown id, a declined page, or a question that is not a page", async () => {
    const { chat, tracked } = open();
    expect(chat.complete("q99")).toBe(false);
    chat.answer(tracked.id, { type: "decline" });
    expect(chat.complete(tracked.id)).toBe(false);
    expect(question(chat, tracked.id).outcome).toBe("declined");
    const other = track(chat.ask({ title: "Run?", ask: ALLOW }));
    const before = chat.get();
    expect(chat.complete(other.id)).toBe(false);
    expect(chat.dismiss(other.id)).toBe(false);
    expect(chat.get()).toBe(before);
    await flush();
    expect(other.done).toBe(false);
  });
});

describe("withdrawn by the asker (signal)", () => {
  it("a real AbortSignal fits the signal the store asks for", () => {
    const signal: ChatAbortSignal = new AbortController().signal;
    expect(signal.aborted).toBe(false);
  });
  it("abort while open: the question is withdrawn and the promise says so", async () => {
    const chat = createChat();
    const controller = new AbortController();
    const tracked = track(chat.ask({ title: "Run?", ask: ALLOW }, { signal: controller.signal }));
    const { seen } = watch(chat);
    controller.abort();
    expect(seen).toHaveLength(1);
    expect(question(chat, tracked.id)).toMatchObject({ outcome: "withdrawn", status: "idle" });
    await flush();
    expect(tracked.result).toEqual({ type: "withdrawn" });
    expect(chat.answer(tracked.id, { type: "option", optionId: "allow" })).toBe(false);
  });
  it("withdraw(id) does the same without a signal, once", async () => {
    const chat = createChat();
    const tracked = track(chat.ask({ title: "Run?", ask: ALLOW }));
    const page = track(chat.ask({ title: "Sign in", ask: PAGE }));
    chat.answer(page.id, { type: "accept" });
    expect(chat.withdraw(tracked.id)).toBe(true);
    expect(question(chat, tracked.id)).toMatchObject({ outcome: "withdrawn", status: "idle" });
    const after = chat.get();
    expect(chat.withdraw(tracked.id)).toBe(false);
    expect(chat.withdraw(page.id)).toBe(false); // already answered as far as the asker is concerned
    expect(chat.withdraw("q99")).toBe(false);
    expect(chat.get()).toBe(after);
    await flush();
    expect(tracked).toMatchObject({ times: 1, result: { type: "withdrawn" } });
    expect(question(chat, page.id).outcome).toBe("awaiting");
  });
  it("a signal that is already aborted: recorded as withdrawn in one step", async () => {
    const chat = createChat();
    const { seen } = watch(chat);
    const tracked = track(chat.ask({ title: "Run?", ask: ALLOW }, { signal: AbortSignal.abort() }));
    expect(seen).toHaveLength(1);
    expect(question(chat, tracked.id).outcome).toBe("withdrawn");
    await flush();
    expect(tracked.result).toEqual({ type: "withdrawn" });
  });
  it("abort after the answer changes nothing, and the store has let go of the signal", async () => {
    const chat = createChat();
    const controller = new AbortController();
    const add = vi.spyOn(controller.signal, "addEventListener");
    const remove = vi.spyOn(controller.signal, "removeEventListener");
    const tracked = track(chat.ask({ title: "Run?", ask: ALLOW }, { signal: controller.signal }));
    expect(add).toHaveBeenCalledTimes(1);
    chat.answer(tracked.id, { type: "option", optionId: "allow" });
    expect(remove).toHaveBeenCalledTimes(1);
    expect(remove.mock.calls[0][1]).toBe(add.mock.calls[0][1]);
    const after = chat.get();
    controller.abort();
    expect(chat.get()).toBe(after);
    await flush();
    expect(tracked.times).toBe(1);
    expect(tracked.result).toEqual({ type: "option", optionId: "allow" });
  });
  it("a signal that throws when it is let go of, or listened to, cannot strand the question", async () => {
    const reported = vi.spyOn(console, "error").mockImplementation(() => {});
    const chat = createChat();
    const nope = new Error("nope");
    const sticky: ChatAbortSignal = {
      aborted: false,
      addEventListener() {},
      removeEventListener() {
        throw nope;
      },
    };
    const first = track(chat.ask({ title: "Run?", ask: ALLOW }, { signal: sticky }));
    const second = track(chat.ask({ title: "Run?", ask: ALLOW }, { signal: sticky }));
    expect(chat.answer(first.id, { type: "option", optionId: "allow" })).toBe(true);
    chat.stop();
    await flush();
    expect(first).toMatchObject({ times: 1, result: { type: "option", optionId: "allow" } });
    expect(second).toMatchObject({ times: 1, result: { type: "cancel" } });
    expect(openQuestions(chat.get())).toEqual([]);
    expect(chat.answer(first.id, { type: "option", optionId: "reject" })).toBe(false);
    expect(reported).toHaveBeenCalledWith(nope);
    const deaf: ChatAbortSignal = {
      aborted: false,
      addEventListener() {
        throw nope;
      },
      removeEventListener() {},
    };
    const third = track(chat.ask({ title: "Run?", ask: ALLOW }, { signal: deaf }));
    expect(question(chat, third.id)).toMatchObject({ status: "blocked" });
    expect(chat.answer(third.id, { type: "option", optionId: "allow" })).toBe(true);
    await flush();
    expect(third.times).toBe(1);
  });
  it("abort after a page was accepted leaves the awaited record alone", async () => {
    const chat = createChat();
    const controller = new AbortController();
    const tracked = track(chat.ask({ title: "Sign in", ask: PAGE }, { signal: controller.signal }));
    chat.answer(tracked.id, { type: "accept" });
    controller.abort();
    expect(question(chat, tracked.id).outcome).toBe("awaiting");
    expect(chat.ask({ title: "No signal", ask: ALLOW }, { signal: null }).id).toBe("q2");
  });
});

describe("stop", () => {
  it("cancels every open options question, in a turn or not, and the other questions of turns in flight", async () => {
    const chat = createChat();
    const outsideOptions = track(chat.ask({ title: "Background permission", ask: ALLOW }));
    const outsideForm = track(chat.ask({ title: "Background form", ask: FORM }));
    const outsidePage = track(chat.ask({ title: "Sign in", ask: PAGE }));
    const awaited = track(chat.ask({ title: "Another page", ask: PAGE }));
    chat.answer(awaited.id, { type: "accept" });
    const turn = chat.startTurn(text("go"));
    const options = track(chat.ask({ title: "Run?", ask: ALLOW }));
    const form = track(chat.ask({ title: "Which?", ask: FORM }));
    const page = track(chat.ask({ title: "Open docs", ask: PAGE }));
    const unsupported = track(chat.ask({ title: "Odd", ask: UNSUPPORTED }));
    const explicit = track(chat.ask({ title: "Session-wide", ask: FORM }, { turn: null }));
    const { seen } = watch(chat);
    chat.stop();
    expect(seen).toHaveLength(1); // one change, however many questions
    await flush();
    for (const tracked of [outsideOptions, options, form, page, unsupported]) {
      expect(tracked.result, tracked.id).toEqual({ type: "cancel" });
      expect(question(chat, tracked.id), tracked.id).toMatchObject({ outcome: "cancelled", status: "idle" });
    }
    for (const tracked of [outsideForm, outsidePage, explicit]) {
      expect(tracked.done, tracked.id).toBe(false);
      expect(question(chat, tracked.id).outcome, tracked.id).toBeUndefined();
    }
    expect(question(chat, awaited.id).outcome).toBe("awaiting");
    expect(chat.get().turn).toBe("running"); // the turn is over when the agent says so
    expect(chat.get().turns).toEqual([turn]);
    // what was left alone is still answerable
    expect(chat.answer(outsidePage.id, { type: "accept" })).toBe(true);
    expect(chat.answer(outsideForm.id, { type: "form", values: { dry: false } })).toBe(true);
  });
  it("with nothing open changes nothing", () => {
    const chat = createChat();
    chat.startTurn(text("go"));
    const before = chat.get();
    chat.stop();
    expect(chat.get()).toBe(before);
  });
  it("a question that arrives after Stop, in a turn that was stopped, is cancelled at once and recorded", async () => {
    const chat = createChat();
    const turn = chat.startTurn(text("go"));
    chat.stop();
    const { seen } = watch(chat);
    const late = track(chat.ask({ title: "Too late", ask: ALLOW }));
    const lateForm = track(chat.ask({ title: "Also late", ask: FORM }));
    expect(seen).toHaveLength(2);
    await flush();
    expect(late.result).toEqual({ type: "cancel" });
    expect(lateForm.result).toEqual({ type: "cancel" });
    expect(question(chat, late.id)).toMatchObject({ title: "Too late", outcome: "cancelled", turn });
    // a question that belongs to no turn is not part of what was stopped
    const session = track(chat.ask({ title: "Sign in", ask: PAGE }, { turn: null }));
    await flush();
    expect(session.done).toBe(false);
    // once the turn has ended, Stop is over
    chat.endTurn(turn, CANCELLED);
    const next = chat.startTurn(text("again"));
    const fresh = track(chat.ask({ title: "Fresh", ask: ALLOW }));
    await flush();
    expect(fresh.done).toBe(false);
    expect(question(chat, fresh.id).turn).toBe(next);
    expect(chat.answer(fresh.id, { type: "option", optionId: "allow" })).toBe(true);
  });
  it("Stop is forgotten once its turn ended, the connection closed or the store was reset: a late question for that turn stays open", async () => {
    const ways: ((chat: ChatStore, turn: number) => void)[] = [
      (chat, turn) => chat.endTurn(turn, CANCELLED),
      (chat) => chat.close(),
      (chat) => chat.reset(chat.get()),
    ];
    for (const end of ways) {
      const chat = createChat();
      const turn = chat.startTurn(text("go"));
      chat.stop();
      end(chat, turn);
      const late = track(chat.ask({ title: "Late", ask: ALLOW }, { turn }));
      await flush();
      expect(late.done).toBe(false);
      expect(question(chat, late.id)).toMatchObject({ status: "blocked", turn });
    }
  });
  it("Stop with no turn in flight does not poison the next turn", async () => {
    const chat = createChat();
    chat.stop();
    chat.startTurn(text("go"));
    const tracked = track(chat.ask({ title: "Run?", ask: ALLOW }));
    await flush();
    expect(tracked.done).toBe(false);
  });
});

describe("endTurn", () => {
  const setup = () => {
    const chat = createChat();
    const outside = track(chat.ask({ title: "Sign in", ask: PAGE }));
    const first = chat.startTurn(text("one"));
    const inFirst = track(chat.ask({ title: "First?", ask: ALLOW }));
    const formInFirst = track(chat.ask({ title: "First form?", ask: FORM }));
    const second = chat.startTurn(text("two"));
    const inSecond = track(chat.ask({ title: "Second?", ask: ALLOW }, { turn: second }));
    return { chat, outside, first, inFirst, formInFirst, second, inSecond };
  };
  for (const [name, end] of [
    ["cancelled", CANCELLED],
    ["an error", { kind: "error", message: "boom" }],
  ] as const)
    it(`${name} cancels the questions opened during THAT turn and no others`, async () => {
      const { chat, outside, first, inFirst, formInFirst, inSecond } = setup();
      const { seen } = watch(chat);
      chat.endTurn(first, end);
      expect(seen).toHaveLength(1);
      await flush();
      expect(inFirst.result).toEqual({ type: "cancel" });
      expect(formInFirst.result).toEqual({ type: "cancel" });
      expect(question(chat, inFirst.id).outcome).toBe("cancelled");
      expect(outside.done).toBe(false);
      expect(inSecond.done).toBe(false);
      expect(openQuestions(chat.get()).map((q) => q.title)).toEqual(["Sign in", "Second?"]);
      expect(chat.get().turn).toBe("running");
    });
  for (const reason of ["end_turn", "max_tokens", "max_turn_requests", "refusal", "something_new"])
    it(`${reason} leaves every question open and answerable`, async () => {
      const { chat, outside, first, inFirst, formInFirst, second, inSecond } = setup();
      chat.endTurn(first, { kind: "stop", reason });
      chat.endTurn(second, { kind: "stop", reason });
      await flush();
      for (const tracked of [outside, inFirst, formInFirst, inSecond]) expect(tracked.done).toBe(false);
      expect(chat.get().turns).toEqual([]);
      expect(chat.answer(inFirst.id, { type: "option", optionId: "allow" })).toBe(true);
      expect(chat.answer(outside.id, { type: "accept" })).toBe(true);
      await flush();
      expect(inFirst.result).toEqual({ type: "option", optionId: "allow" });
    });
  it("an unknown turn, and a turn that already ended, change nothing", () => {
    const chat = createChat();
    const turn = chat.startTurn(text("go"));
    const tracked = track(chat.ask({ title: "Run?", ask: ALLOW }));
    chat.endTurn(turn, END);
    const after = chat.get();
    const { seen } = watch(chat);
    chat.endTurn(turn, CANCELLED); // would cancel the question if it were applied twice
    chat.endTurn(99, { kind: "error", message: "x" });
    expect(seen).toHaveLength(0);
    expect(chat.get()).toBe(after);
    expect(question(chat, tracked.id).outcome).toBeUndefined();
    expect(notices(chat)).toEqual([]);
  });
  it("a stopped tool with a question of that turn ends idle, not blocked", () => {
    const chat = createChat();
    const turn = chat.startTurn(text("go"));
    chat.update((state) => upsertTool(state, { toolCallId: "c1", status: "running" }));
    chat.ask({ title: "Run?", ask: ALLOW, toolId: (findTool(chat.get(), "c1") as ChatTool).id });
    chat.endTurn(turn, CANCELLED);
    expect(findTool(chat.get(), "c1")).toMatchObject({ status: "idle", reported: "idle", note: "Stopped" });
    expect(chat.get().turn).toBe("idle");
  });
});

describe("startTurn", () => {
  it("returns numbers that are never reused: across turns, a reset, and a state restored from before", () => {
    const chat = createChat();
    const a = chat.startTurn(text("one"));
    const b = chat.startTurn([]);
    expect(chat.get()).toMatchObject({ turn: "running", turns: [a, b] });
    expect(chat.get().items).toEqual([
      { kind: "message", id: "m1", from: "user", parts: text("one"), local: true, turn: a },
    ]);
    chat.endTurn(a, END);
    chat.endTurn(b, END);
    const saved = chat.get();
    chat.reset();
    const c = chat.startTurn(text("three"));
    expect(new Set([a, b, c]).size).toBe(3);
    const revived = createChat({ initial: saved });
    const d = revived.startTurn(text("four"));
    expect(d).toBeGreaterThan(a); // `a` is still written on a message of the restored transcript
    const adopted = createChat();
    adopted.reset(saved);
    expect(adopted.startTurn(text("five"))).toBeGreaterThan(a);
  });
});

describe("startTurn and turns put in the state by someone else", () => {
  it("never hands out a number the state already mentions", () => {
    const chat = createChat();
    chat.update((state) => startTurn(state, 1, text("through update")));
    chat.update((state) => startTurn(state, 7, []));
    const turn = chat.startTurn(text("through the store"));
    expect(turn).toBe(8);
    expect(chat.get().turns).toEqual([1, 7, 8]);
    chat.endTurn(turn, END);
    expect(chat.get().turns).toEqual([1, 7]);
    expect(chat.startTurn([])).toBe(9);
  });
});

describe("close", () => {
  it("with no turn in flight still stops what was waiting on the agent, and says why", async () => {
    const chat = createChat();
    chat.update((state) => upsertTool(state, { toolCallId: "c1", status: "running" }));
    chat.update((state) => upsertTool(state, { toolCallId: "c2" }));
    chat.update((state) => ({ ...state, plan: [{ title: "A", status: "running" }] }));
    const { seen } = watch(chat);
    chat.close();
    expect(seen).toHaveLength(1);
    expect(findTool(chat.get(), "c1")).toMatchObject({ status: "idle", note: "Stopped" });
    expect(findTool(chat.get(), "c2")).toMatchObject({ status: "idle", note: "Stopped" });
    expect(chat.get().plan).toEqual([{ title: "A", status: "idle" }]);
    expect(chat.get()).toMatchObject({ turn: "failed", turns: [] });
    expect(notices(chat)).toEqual([
      expect.objectContaining({ status: "failed", title: "Connection lost", reason: "error" }),
    ]);
    const after = chat.get();
    chat.close();
    expect(chat.get()).toBe(after); // nothing left to stop: no second notice
    expect(chat.startTurn(text("back"))).toBe(1);
    expect(chat.get().turn).toBe("running");
  });
  it("with no turn in flight and only a question (or an awaited page) open: withdrawn, with one notice that says why", async () => {
    for (const accept of [false, true]) {
      const chat = createChat();
      const tracked = track(chat.ask({ title: "Sign in", ask: PAGE }));
      if (accept) chat.answer(tracked.id, { type: "accept" });
      chat.close("The agent exited");
      await flush();
      expect(tracked.result).toEqual(accept ? { type: "accept" } : { type: "withdrawn" });
      expect(question(chat, tracked.id).outcome).toBe(accept ? "cancelled" : "withdrawn");
      expect(notices(chat)).toEqual([expect.objectContaining({ status: "failed", title: "The agent exited" })]);
      expect(chat.get().turn).toBe("failed");
    }
  });
  it("withdraws every open question, ends awaited pages, and ends the turns in flight with one failed notice", async () => {
    const chat = createChat();
    const outside = track(chat.ask({ title: "Sign in", ask: PAGE }));
    const awaited = track(chat.ask({ title: "Docs", ask: PAGE }));
    chat.answer(awaited.id, { type: "accept" });
    chat.startTurn(text("one"));
    chat.startTurn(text("two"));
    chat.update((state) => upsertTool(state, { toolCallId: "c1", status: "running" }));
    chat.update((state) => appendChunk(state, "agent", { type: "text", text: "streaming" }));
    const inTurn = track(chat.ask({ title: "Run?", ask: ALLOW }));
    const form = track(chat.ask({ title: "Which?", ask: FORM }));
    const { seen } = watch(chat);
    chat.close();
    expect(seen).toHaveLength(1);
    await flush();
    for (const tracked of [outside, inTurn, form]) {
      expect(tracked.result, tracked.id).toEqual({ type: "withdrawn" });
      expect(question(chat, tracked.id), tracked.id).toMatchObject({ outcome: "withdrawn", status: "idle" });
    }
    expect(question(chat, awaited.id)).toMatchObject({ outcome: "cancelled", status: "idle" });
    expect(chat.get()).toMatchObject({ turn: "failed", turns: [] });
    expect(notices(chat)).toEqual([
      expect.objectContaining({ status: "failed", title: "Connection lost", reason: "error" }),
    ]);
    expect(findTool(chat.get(), "c1")).toMatchObject({ status: "idle", note: "Stopped" });
    for (const item of chat.get().items) {
      expect(item).not.toHaveProperty("live");
      expect(item).not.toHaveProperty("local");
    }
  });
  it("after a turn that has just failed with an error, closing ends what still waits without a second notice", async () => {
    const chat = createChat();
    const awaited = track(chat.ask({ title: "Docs", ask: PAGE }));
    chat.answer(awaited.id, { type: "accept" });
    const outside = track(chat.ask({ title: "Sign in", ask: PAGE }));
    const turn = chat.startTurn(text("go"));
    chat.endTurn(turn, { kind: "error", message: "ACP connection closed" });
    expect(notices(chat)).toHaveLength(1);
    chat.close();
    await flush();
    expect(outside.result).toEqual({ type: "withdrawn" });
    expect(question(chat, awaited.id).outcome).toBe("cancelled");
    expect(notices(chat)).toEqual([expect.objectContaining({ status: "failed", title: "ACP connection closed" })]);
    expect(chat.get()).toMatchObject({ turn: "failed", turns: [] });
  });
  it("something said after the failed turn means closing is news again: it gets its notice", async () => {
    const chat = createChat();
    const turn = chat.startTurn(text("go"));
    chat.endTurn(turn, { kind: "error", message: "Rate limited" });
    const later = track(chat.ask({ title: "Sign in", ask: PAGE }));
    chat.close();
    await flush();
    expect(later.result).toEqual({ type: "withdrawn" });
    expect(notices(chat).map((notice) => notice.title)).toEqual(["Rate limited", "Connection lost"]);
  });
  it("says why when told, and is idempotent", () => {
    const chat = createChat();
    chat.startTurn(text("go"));
    chat.close("The agent process exited");
    expect(notices(chat)).toEqual([expect.objectContaining({ title: "The agent process exited" })]);
    const after = chat.get();
    chat.close("again");
    chat.close();
    expect(chat.get()).toBe(after);
  });
  it("with nothing in flight and nothing open changes nothing", () => {
    const chat = createChat();
    chat.update((state) => appendChunk(state, "agent", { type: "text", text: "hi" }));
    const before = chat.get();
    chat.close();
    expect(chat.get()).toBe(before);
  });
  it("the store lives on: after a reconnect new questions get new ids and are answerable; old ones stay as they ended", async () => {
    const chat = createChat();
    const old = track(chat.ask({ title: "Run?", ask: ALLOW }));
    chat.close();
    expect(chat.answer(old.id, { type: "option", optionId: "allow" })).toBe(false);
    const turn = chat.startTurn(text("after reconnect"));
    expect(chat.get().turn).toBe("running");
    const fresh = track(chat.ask({ title: "Run?", ask: ALLOW }));
    expect(fresh.id).not.toBe(old.id);
    expect(chat.answer(fresh.id, { type: "option", optionId: "allow" })).toBe(true);
    chat.endTurn(turn, END);
    await flush();
    expect(old.result).toEqual({ type: "withdrawn" });
    expect(fresh.result).toEqual({ type: "option", optionId: "allow" });
    expect(question(chat, old.id).outcome).toBe("withdrawn");
    expect(question(chat, fresh.id).outcome).toBe("answered");
    expect(chat.get().turn).toBe("idle");
    const ids = chat.get().items.map((item) => item.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
  it("a question asked while Stop was pending is not held against the next connection", async () => {
    const chat = createChat();
    chat.startTurn(text("go"));
    chat.stop();
    chat.close();
    chat.startTurn(text("again"));
    const tracked = track(chat.ask({ title: "Run?", ask: ALLOW }));
    await flush();
    expect(tracked.done).toBe(false);
  });
});

describe("reset and initial", () => {
  it("reset withdraws what is pending, then starts empty; ids keep counting", async () => {
    const chat = createChat();
    chat.startTurn(text("go"));
    const tracked = track(chat.ask({ title: "Run?", ask: ALLOW }));
    const { seen } = watch(chat);
    chat.reset();
    expect(seen).toHaveLength(1);
    await flush();
    expect(tracked.result).toEqual({ type: "withdrawn" });
    expect(chat.get()).toMatchObject({ items: [], turn: "idle", turns: [], plan: null });
    expect(chat.answer(tracked.id, { type: "option", optionId: "allow" })).toBe(false);
    const fresh = chat.ask({ title: "New", ask: ALLOW });
    expect(fresh.id).not.toBe(tracked.id);
    expect(chat.answer(fresh.id, { type: "option", optionId: "allow" })).toBe(true);
  });
  it("a state that was persisted with questions open comes back with nothing waiting: its buttons would do nothing", () => {
    let saved = createChatState();
    saved = appendChunk(saved, "agent", { type: "text", text: "earlier" });
    saved = upsertTool(saved, { toolCallId: "c1", status: "running" });
    saved = openQuestion(saved, { title: "Old question", ask: ALLOW, toolId: "t2" });
    saved = openQuestion(saved, { title: "Old page", ask: PAGE });
    saved = settleQuestion(saved, "q4", "awaiting", { type: "accept" });
    const json = JSON.parse(JSON.stringify(saved)) as ChatState;
    for (const chat of [
      createChat({ initial: json }),
      (() => {
        const c = createChat();
        c.reset(json);
        return c;
      })(),
    ]) {
      expect(openQuestions(chat.get())).toEqual([]);
      expect(question(chat, "q3")).toMatchObject({ outcome: "cancelled", status: "idle" });
      expect(question(chat, "q4")).toMatchObject({ outcome: "cancelled" });
      expect(findTool(chat.get(), "c1")).toMatchObject({ status: "idle", note: "Stopped" });
      expect(chat.answer("q3", { type: "option", optionId: "allow" })).toBe(false);
      expect(chat.complete("q4")).toBe(false);
      const fresh = chat.ask({ title: "New", ask: ALLOW });
      expect(fresh.id).toBe("q5");
      expect(chat.answer(fresh.id, { type: "option", optionId: "allow" })).toBe(true);
    }
    expect(chatRestore(json)).toEqual(createChat({ initial: json }).get());
  });
});

describe("update cannot break the invariant", () => {
  it("a question opened behind the store's back is closed at once: nobody would hear its answer", () => {
    const chat = createChat();
    chat.update((state) => openQuestion(state, { title: "Orphan", ask: ALLOW }));
    expect(openQuestions(chat.get())).toEqual([]);
    expect(question(chat, "q1")).toMatchObject({ outcome: "cancelled", status: "idle" });
    expect(chat.answer("q1", { type: "option", optionId: "allow" })).toBe(false);
  });
  it("a question ended behind the store's back still resolves its promise, with what the record says", async () => {
    const chat = createChat();
    const answered = track(chat.ask({ title: "A", ask: ALLOW }));
    const declined = track(chat.ask({ title: "B", ask: FORM }));
    const restored = track(chat.ask({ title: "C", ask: ALLOW }));
    const page = track(chat.ask({ title: "D", ask: PAGE }));
    const kept = track(chat.ask({ title: "E", ask: ALLOW }));
    chat.update((state) => settleQuestion(state, answered.id, "answered", { type: "option", optionId: "reject" }));
    chat.update((state) => settleQuestion(state, declined.id, "declined", { type: "decline" }));
    chat.update((state) => settleQuestion(state, restored.id, "cancelled"));
    chat.update((state) => settleQuestion(state, page.id, "awaiting", { type: "accept" }));
    await flush();
    expect(answered.result).toEqual({ type: "option", optionId: "reject" });
    expect(declined.result).toEqual({ type: "decline" });
    expect(restored.result).toEqual({ type: "cancel" });
    expect(page.result).toEqual({ type: "accept" });
    expect(kept.done).toBe(false);
    expect(chat.answer(answered.id, { type: "option", optionId: "allow" })).toBe(false);
    // and a transcript replaced wholesale leaves nobody waiting
    chat.update(() => createChatState());
    await flush();
    expect(kept.result).toEqual({ type: "withdrawn" });
    expect(kept.times).toBe(1);
  });
  it("an update that throws changes nothing", () => {
    const chat = createChat();
    const tracked = track(chat.ask({ title: "A", ask: ALLOW }));
    const before = chat.get();
    expect(() =>
      chat.update(() => {
        throw new Error("bad reducer");
      }),
    ).toThrow("bad reducer");
    expect(chat.get()).toBe(before);
    expect(chat.answer(tracked.id, { type: "option", optionId: "allow" })).toBe(true);
  });
});

/* ── 300 random lives of a store ── */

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

describe("the invariant holds through random sequences", () => {
  it("300 sequences of ask / answer / stop / endTurn / abort / complete / dismiss / update / close / reset", async () => {
    const answers: ChatAnswer[] = [
      { type: "option", optionId: "allow" },
      { type: "option", optionId: "ghost" },
      { type: "form", values: { dry: true } },
      { type: "form", values: { nope: 1 as never } },
      { type: "accept" },
      { type: "decline" },
      { type: "cancel" },
    ];
    const ends = [END, CANCELLED, { kind: "error", message: "x" }, { kind: "stop", reason: "refusal" }] as const;
    let settledTotal = 0;
    for (let sequence = 0; sequence < 300; sequence++) {
      const random = prng(sequence * 2654435761 + 17);
      const pick = <T>(list: readonly T[]): T => list[Math.floor(random() * list.length)];
      const chat = createChat();
      const asks: (Tracked & { controller: AbortController })[] = [];
      const turns: number[] = [];
      let notifications = 0;
      let lastNotified: ChatState | undefined;
      chat.subscribe((state) => {
        expect(state).not.toBe(lastNotified);
        lastNotified = state;
        notifications++;
      });
      const log: string[] = [];
      const verify = async (after: string) => {
        await flush();
        const context = `sequence ${sequence} after ${after} (${log.join(" ")})`;
        const open = new Set(openQuestions(chat.get()).map((q) => q.id));
        for (const tracked of asks) {
          expect(tracked.failed, `${context}: ${tracked.id} rejected`).toBe(false);
          expect(tracked.times, `${context}: ${tracked.id} settled more than once`).toBeLessThanOrEqual(1);
          // open in the state ⇔ the promise is pending
          expect(
            open.has(tracked.id),
            `${context}: ${tracked.id} open=${open.has(tracked.id)} done=${tracked.done}`,
          ).toBe(!tracked.done);
          open.delete(tracked.id);
          const record = chat.get().items.find((item) => item.id === tracked.id) as ChatQuestion | undefined;
          if (!tracked.done || !record) continue;
          const expected: Record<string, unknown> = {
            answered: record.answer,
            declined: { type: "decline" },
            cancelled: record.answer?.type === "accept" ? { type: "accept" } : { type: "cancel" },
            withdrawn: { type: "withdrawn" },
            awaiting: { type: "accept" },
          };
          expect(tracked.result, `${context}: ${tracked.id} ${record.outcome}`).toEqual(
            expected[record.outcome as string],
          );
        }
        expect([...open], `${context}: open with no promise`).toEqual([]);
        expect(chat.get().turn === "running", context).toBe(chat.get().turns.length > 0);
      };
      const steps = 10 + Math.floor(random() * 40);
      for (let step = 0; step < steps; step++) {
        const roll = Math.floor(random() * 20);
        const before = chat.get();
        const count = notifications;
        if (roll <= 5) {
          const controller = new AbortController();
          if (random() < 0.05) controller.abort();
          const turn = random() < 0.15 ? null : random() < 0.1 && turns.length > 0 ? pick(turns) : undefined;
          const asked = chat.ask(
            { title: `Q${asks.length}`, ask: pick([ALLOW, ALLOW, FORM, PAGE, UNSUPPORTED]) },
            { signal: controller.signal, turn },
          );
          asks.push(Object.assign(track(asked), { controller }));
          log.push("ask");
        } else if (roll <= 9 && asks.length > 0) {
          const changed = chat.answer(pick(asks).id, pick(answers));
          expect(chat.get() !== before, "answer() says whether it did something").toBe(changed);
          log.push("answer");
        } else if (roll === 10) {
          chat.stop();
          log.push("stop");
        } else if (roll <= 12) {
          turns.push(chat.startTurn(random() < 0.8 ? text("go") : []));
          log.push("start");
        } else if (roll <= 14 && turns.length > 0) {
          chat.endTurn(pick(turns), pick(ends));
          log.push("end");
        } else if (roll === 15 && asks.length > 0) {
          if (random() < 0.5) pick(asks).controller.abort();
          else chat.withdraw(pick(asks).id);
          log.push("abort");
        } else if (roll === 16 && asks.length > 0) {
          const id = pick(asks).id;
          if (random() < 0.5) chat.complete(id);
          else chat.dismiss(id);
          log.push("page");
        } else if (roll === 17) {
          const kind = Math.floor(random() * 4);
          if (kind === 0) chat.update((state) => appendChunk(state, "agent", { type: "text", text: "x" }));
          else if (kind === 1) chat.update((state) => openQuestion(state, { title: "behind the back", ask: ALLOW }));
          else if (kind === 2 && asks.length > 0)
            chat.update((state) => settleQuestion(state, pick(asks).id, "answered", { type: "accept" }));
          else chat.update(chatRestore);
          log.push(`update${kind}`);
        } else if (roll === 18) {
          chat.close();
          log.push("close");
          await flush();
          expect(
            asks.filter((tracked) => !tracked.done).map((tracked) => tracked.id),
            `sequence ${sequence}: pending after close`,
          ).toEqual([]);
        } else if (roll === 19 && random() < 0.4) {
          chat.reset(random() < 0.5 ? undefined : before);
          log.push("reset");
        }
        expect(
          notifications - count,
          `sequence ${sequence}: at most... a notification only for a change`,
        ).toBeGreaterThanOrEqual(chat.get() === before ? 0 : 1);
        if (chat.get() === before) expect(notifications).toBe(count);
        await verify(log[log.length - 1] ?? "nothing");
      }
      chat.close();
      await verify("the final close");
      expect(
        asks.every((tracked) => tracked.done && tracked.times === 1),
        `sequence ${sequence}: all settled exactly once`,
      ).toBe(true);
      settledTotal += asks.length;
    }
    expect(settledTotal).toBeGreaterThan(1000); // the walk really did ask questions
  });
});
