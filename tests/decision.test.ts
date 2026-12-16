// @vitest-environment jsdom
// A decision: options with a line of consequence, one recommended, and an answer in words. The model (what an answer
// in words is and when it fits), the card (read as VNodes), the controllers (run in a page) and the ACP edge, which
// has no place for words and refuses them.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { acpAnswer } from "../src/core/chat/acp";
import { createAcpChat } from "../src/core/chat/acp-chat";
import {
  answeredQuestion,
  answerLabel,
  answerOutcome,
  decisionQuestion,
  type ChatAnswer,
  type ChatAsk,
  type ChatQuestion,
} from "../src/core/chat/chat-model";
import {
  ANSWER_GUARD_MS,
  attachQuestion,
  chatQuestion,
  findQuestion,
  OTHER_ANSWER_KEY,
  OTHER_EMPTY,
  primaryOption,
} from "../src/core/chat/chat-question";
import { createChat } from "../src/core/chat/chat-store";
import { attachChat } from "../src/core/chat/chat-thread";
import { toHtml, type VChild, type VNode } from "../src/core/vnode";

/* ── reading a VNode tree ── */

function all(root: VChild, test: (node: VNode) => boolean, out: VNode[] = []): VNode[] {
  if (typeof root === "string") return out;
  if (test(root)) out.push(root);
  for (const child of root.children) all(child, test, out);
  return out;
}
const text = (node: VChild): string => (typeof node === "string" ? node : node.children.map(text).join(""));
const part = (name: string) => (node: VNode) => node.attrs["data-part"] === name;
const tag = (name: string) => (node: VNode) => node.tag === name;
const classes = (node: VNode) => String(node.attrs.class ?? "").split(/\s+/);
const isPrimary = (node: VNode) => classes(node).includes("bg-signal");

/* ── fixtures ── */

const DECISION = {
  id: "d1",
  title: "Drop five deliveries to a gone endpoint?",
  detail: "The endpoint answers 410 Gone.",
  options: [
    { id: "drop", label: "Drop them", detail: "Deleted, not retried.", recommended: true },
    { id: "pause", label: "Pause the endpoint", detail: "They wait." },
    { id: "retry", label: "Keep retrying" },
  ],
  other: { label: "Something else", placeholder: "Tell the agent" },
};
const decision = (more: Partial<typeof DECISION> = {}) => decisionQuestion({ ...DECISION, ...more });
const ask = (more: Partial<Extract<ChatAsk, { type: "options" }>> = {}): ChatAsk => ({
  ...(decision().ask as Extract<ChatAsk, { type: "options" }>),
  ...more,
});

describe("decisionQuestion and answeredQuestion: a decision outside a chat", () => {
  it("makes an open question with the options as given, neutral unless they say otherwise", () => {
    const q = decision();
    expect(q).toEqual({
      kind: "question",
      id: "d1",
      title: DECISION.title,
      detail: DECISION.detail,
      ask: {
        type: "options",
        options: DECISION.options.map((option) => ({ ...option, intent: "neutral" })),
        other: DECISION.other,
      },
      status: "blocked",
    });
    expect(decisionQuestion({ title: "Go?", options: [{ id: "y", label: "Yes", intent: "allow" }] })).toEqual({
      kind: "question",
      id: "decision",
      title: "Go?",
      ask: { type: "options", options: [{ id: "y", label: "Yes", intent: "allow" }] },
      status: "blocked",
    });
  });

  it("settles a question with an option or words, and leaves it alone for an answer that does not fit", () => {
    const q = decision();
    expect(answeredQuestion(q, { type: "option", optionId: "pause" })).toEqual({
      ...q,
      status: "done",
      outcome: "answered",
      answer: { type: "option", optionId: "pause" },
      answerLabel: "Pause the endpoint",
    });
    expect(answeredQuestion(q, { type: "text", text: "Ask the owner" })).toMatchObject({
      outcome: "answered",
      status: "done",
      answer: { type: "text", text: "Ask the owner" },
      answerLabel: "Ask the owner",
    });
    expect(answeredQuestion(q, { type: "option", optionId: "nope" })).toBe(q);
    expect(answeredQuestion(q, { type: "text", text: "   " })).toBe(q);
    // a question that has ended stays as it ended
    const done = answeredQuestion(q, { type: "option", optionId: "drop" });
    expect(answeredQuestion(done, { type: "option", optionId: "pause" })).toBe(done);
  });
});

describe("an answer in words", () => {
  it("fits an options ask only when it takes words and they are not blank", () => {
    expect(answerOutcome(ask(), { type: "text", text: "Wait for Ana" })).toBe("answered");
    expect(answerOutcome(ask(), { type: "text", text: " \n " })).toBeNull();
    expect(answerOutcome(ask(), { type: "text", text: 4 } as unknown as ChatAnswer)).toBeNull();
    expect(answerOutcome(ask({ other: undefined }), { type: "text", text: "Wait" })).toBeNull();
    expect(answerOutcome({ type: "form", fields: [] }, { type: "text", text: "Wait" })).toBeNull();
    expect(
      answerOutcome({ type: "url", url: "https://a.example", host: "a.example" }, { type: "text", text: "x" }),
    ).toBe(null);
    // the options still answer as they did
    expect(answerOutcome(ask(), { type: "option", optionId: "retry" })).toBe("answered");
  });

  it("is its own label, on one line and clipped", () => {
    expect(answerLabel({ ask: ask() }, { type: "text", text: "Ask\nthe   owner" })).toBe("Ask the owner");
    expect([...answerLabel({ ask: ask() }, { type: "text", text: "x".repeat(300) })!].length).toBe(120);
  });

  it("is kept by the store as its own copy, and refused where the question takes no words", () => {
    const chat = createChat();
    const asked = chat.ask({ title: "Drop them?", ask: ask() });
    const plain = chat.ask({ title: "Allow?", ask: ask({ other: undefined }) });
    const given = { type: "text" as const, text: "Ask the owner" };
    expect(chat.answer(plain.id, { type: "text", text: "Hm" })).toBe(false);
    expect(chat.answer(asked.id, { type: "text", text: "" })).toBe(false);
    expect(chat.answer(asked.id, given)).toBe(true);
    given.text = "changed afterwards";
    const settled = findQuestion(chat.get().items, asked.id)!;
    expect(settled.answer).toEqual({ type: "text", text: "Ask the owner" });
    expect(settled.answerLabel).toBe("Ask the owner");
    return expect(asked).resolves.toEqual({ type: "text", text: "Ask the owner" });
  });
});

describe("ACP has no answer in words", () => {
  it("acpAnswer gives null for words, for a permission and an elicitation, even where the ask took them", () => {
    const words = { type: "text" as const, text: "Do it differently" };
    expect(acpAnswer("session/request_permission", ask(), words)).toBeNull();
    expect(acpAnswer("elicitation/create", ask(), words)).toBeNull();
    expect(acpAnswer("elicitation/create", { type: "form", fields: [] }, words)).toBeNull();
    // what it does answer is unchanged
    expect(acpAnswer("session/request_permission", ask(), { type: "option", optionId: "drop" })).toEqual({
      outcome: { outcome: "selected", optionId: "drop" },
    });
  });

  it("a permission over ACP takes no words: the store refuses them and the request is still open", async () => {
    const chat = createAcpChat();
    chat.start({ sessionId: "s1" });
    const response = chat.requestPermission({
      sessionId: "s1",
      toolCall: { toolCallId: "c1", title: "Run npm test", kind: "execute", status: "pending" },
      options: [
        { optionId: "allow", name: "Allow", kind: "allow_once" },
        { optionId: "reject", name: "Reject", kind: "reject_once" },
      ],
    });
    const question = chat.get().items.find((item): item is ChatQuestion => item.kind === "question")!;
    expect(question.ask).not.toHaveProperty("other");
    expect(chat.answer(question.id, { type: "text", text: "Only the unit tests" })).toBe(false);
    expect(findQuestion(chat.get().items, question.id)!.outcome).toBeUndefined();
    expect(chat.answer(question.id, { type: "option", optionId: "allow" })).toBe(true);
    expect(await response).toEqual({ outcome: { outcome: "selected", optionId: "allow" } });
  });
});

describe("chatQuestion: a decision", () => {
  const draw = (q: ChatQuestion = decision(), more: { primary?: boolean; errors?: Record<string, string> } = {}) =>
    chatQuestion({ question: q, idPrefix: "p", ...more });

  it("stacks each option as a row: its full-width button, then its line, which describes the button", () => {
    const card = draw();
    const rows = all(card, part("option"));
    expect(rows).toHaveLength(3);
    for (const [n, row] of rows.entries()) {
      const [button, line] = row.children as VNode[];
      expect(button.tag).toBe("button");
      expect(classes(button)).toContain("w-full");
      expect(button.attrs["data-answer-option"]).toBe(DECISION.options[n].id);
      if (DECISION.options[n].detail === undefined) {
        expect(line).toBeFalsy();
        expect(button.attrs["aria-describedby"]).toBeUndefined();
      } else {
        expect(line.attrs["data-part"]).toBe("detail");
        expect(text(line)).toBe(DECISION.options[n].detail);
        expect(button.attrs["aria-describedby"]).toBe(line.attrs.id);
      }
    }
    // ids are made of the prefix and the question: two cards never share one
    const ids = all(card, (node) => typeof node.attrs.id === "string").map((node) => node.attrs.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.every((id) => String(id).startsWith("p-d1-"))).toBe(true);
  });

  it("without a line under any option draws the buttons as before: no rows", () => {
    const plain = decisionQuestion({ ...DECISION, options: DECISION.options.map(({ detail: _, ...o }) => o) });
    const card = draw(plain);
    expect(all(card, part("option"))).toHaveLength(0);
    const actions = all(card, part("actions"))[0];
    expect((actions.children as VNode[]).map((child) => child.tag)).toEqual(["button", "button", "button"]);
  });

  it("marks the recommended option in words that are part of its name", () => {
    const card = draw();
    const marks = all(card, part("recommended"));
    expect(marks).toHaveLength(1);
    const drop = all(card, (node) => node.attrs["data-answer-option"] === "drop")[0];
    expect(all(drop, part("recommended"))).toHaveLength(1);
    expect(text(drop)).toBe("Drop them, Recommended");
    // the pause is for the ear only
    expect(all(drop, (node) => classes(node).includes("sr-only")).map(text)).toEqual([", "]);
  });

  it("makes the recommended option the primary button of a primary card, wherever it stands", () => {
    const options = [
      { id: "a", label: "A", intent: "neutral" as const },
      { id: "b", label: "B", intent: "reject" as const, recommended: true },
      { id: "c", label: "C", intent: "neutral" as const },
    ];
    const card = draw(decisionQuestion({ title: "Which?", options }), { primary: true });
    const primaries = all(card, tag("button")).filter(isPrimary);
    expect(primaries.map((button) => button.attrs["data-answer-option"])).toEqual(["b"]);
    expect(primaryOption(options)).toBe("b");
    // without a recommendation the first option leads, as before
    expect(primaryOption(options.map(({ recommended: _, ...o }) => o))).toBe("a");
    // a card that does not hold the view's primary has none
    expect(all(draw(decisionQuestion({ title: "Which?", options })), tag("button")).filter(isPrimary)).toEqual([]);
    // the answer in words is never primary
    const send = all(draw(decision(), { primary: true }), (n) => n.attrs.type === "submit")[0];
    expect(isPrimary(send)).toBe(false);
  });

  it("asks for an answer in words in a form of its own: a labelled box and Send answer", () => {
    const card = draw();
    const form = all(card, part("other"))[0];
    expect(form.tag).toBe("form");
    expect(form.attrs["data-question-form"]).toBe("");
    expect(form.attrs.novalidate).toBe("");
    const [input] = all(form, tag("input"));
    const [label] = all(form, tag("label"));
    expect(label.attrs.for).toBe(input.attrs.id);
    expect(text(label)).toBe("Something else");
    expect(input.attrs.placeholder).toBe("Tell the agent");
    expect(input.attrs.type).toBe("text");
    expect(input.attrs["data-other"]).toBe("");
    expect(input.attrs["aria-invalid"]).toBeUndefined();
    expect(all(form, tag("button")).map((b) => [b.attrs.type, text(b)])).toEqual([["submit", "Send answer"]]);
    // a decision without it has none
    expect(all(draw(decision({ other: undefined })), part("other"))).toHaveLength(0);
  });

  it("draws the mistake of the answer in words under the box, and the box is described by it", () => {
    const form = all(draw(decision(), { errors: { [OTHER_ANSWER_KEY]: OTHER_EMPTY } }), part("other"))[0];
    const [input] = all(form, tag("input"));
    const error = all(form, part("error"))[0];
    expect(text(error)).toBe(OTHER_EMPTY);
    expect(input.attrs["aria-invalid"]).toBe("true");
    expect(input.attrs["aria-describedby"]).toBe(error.attrs.id);
  });

  it("writes out marks that reorder letters in the title, the options, their lines and the box's words", () => {
    const flip = "‮";
    const card = draw(
      decisionQuestion({
        title: `Go${flip}?`,
        options: [{ id: "a", label: `A${flip}`, detail: `line${flip}` }],
        other: { label: `Else${flip}`, placeholder: `say${flip}` },
      }),
    );
    expect(toHtml(card)).not.toContain(flip);
  });

  it("once answered in words is one line: Answered, the question, and the words", () => {
    const done = answeredQuestion(decision(), { type: "text", text: "Ask the owner" });
    const line = draw(done);
    expect(all(line, tag("form"))).toHaveLength(0);
    expect(text(all(line, part("label"))[0])).toBe("Answered");
    expect(text(all(line, part("value"))[0])).toBe("Ask the owner");
  });
});

describe("the controllers: an answer in words", () => {
  const disposers: (() => void)[] = [];
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    disposers.splice(0).forEach((off) => off());
    document.body.innerHTML = "";
    vi.useRealTimers();
  });

  const mount = (q: ChatQuestion, errors?: Record<string, string>) => {
    const root = document.createElement("div");
    root.innerHTML = toHtml(chatQuestion({ question: q, idPrefix: "p", errors }));
    document.body.append(root);
    return root;
  };
  const send = (root: Element) => {
    const form = root.querySelector<HTMLFormElement>("[data-part=other]")!;
    const event = new Event("submit", { bubbles: true, cancelable: true });
    form.dispatchEvent(event);
    return event;
  };
  const box = (root: Element) => root.querySelector<HTMLInputElement>("[data-other]")!;

  it("sends the words, trimmed; refuses a blank answer, says why and puts focus back in the box", () => {
    const q = decision();
    const root = mount(q);
    const onAnswer = vi.fn();
    const onInvalid = vi.fn();
    disposers.push(attachQuestion(root, { onAnswer, onInvalid, question: (id) => findQuestion([q], id) }));
    vi.advanceTimersByTime(ANSWER_GUARD_MS);
    box(root).value = "   ";
    const refused = send(root);
    expect(refused.defaultPrevented).toBe(true);
    expect(onAnswer).not.toHaveBeenCalled();
    expect(onInvalid.mock.calls).toEqual([["d1", { other: OTHER_EMPTY }]]);
    document.body.focus();
    vi.advanceTimersByTime(40);
    expect(document.activeElement).toBe(box(root));
    box(root).value = "  Ask the owner first ";
    vi.advanceTimersByTime(ANSWER_GUARD_MS);
    send(root);
    expect(onAnswer.mock.calls).toEqual([["d1", { type: "text", text: "Ask the owner first" }]]);
  });

  it("drops a send too soon after the card appeared, as it drops a press", () => {
    const q = decision();
    const root = mount(q);
    const onAnswer = vi.fn();
    disposers.push(attachQuestion(root, { onAnswer, question: (id) => findQuestion([q], id) }));
    box(root).value = "Now";
    send(root);
    expect(onAnswer).not.toHaveBeenCalled();
  });

  it("attachChat reports a change in the box as an edit of its one message", () => {
    const q = decision();
    const root = mount(q, { [OTHER_ANSWER_KEY]: OTHER_EMPTY });
    const onEdit = vi.fn();
    disposers.push(attachChat(root, { items: () => [q], onAnswer: vi.fn(), onEdit }));
    box(root).value = "A";
    box(root).dispatchEvent(new Event("input", { bubbles: true }));
    expect(onEdit.mock.calls).toEqual([["d1", OTHER_ANSWER_KEY]]);
  });
});
