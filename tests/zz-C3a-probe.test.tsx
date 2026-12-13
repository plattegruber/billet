// @vitest-environment jsdom
// TEMPORARY reviewer probe for C3a. Deleted before the review ends.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { flushSync, mount, unmount } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";
import { chatMessage, chatPart, chatThought, clampLines, chatMore } from "../src/core/chat/chat-message";
import type { ChatItem, ChatMessage, ChatPart, ChatPlanEntry, ChatThought, ChatTool } from "../src/core/chat/chat-model";
import { chatPlan, planProgress } from "../src/core/chat/chat-plan";
import { chatTool, toolNeedsAttention } from "../src/core/chat/chat-tool";
import { STATUSES, type Status } from "../src/core/status";
import { h, toHtml, type VChild, type VNode } from "../src/core/vnode";
import { render } from "../src/react/view";
import View from "../src/svelte/View.svelte";
import { reactive } from "./fixtures/props.svelte";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const SHELLS = ["react", "svelte"] as const;
type Shell = (typeof SHELLS)[number];
const cleanups: (() => void)[] = [];
let errors: MockInstance<typeof console.error>;
let warnings: MockInstance<typeof console.warn>;
beforeEach(() => {
  errors = vi.spyOn(console, "error").mockImplementation(() => {});
  warnings = vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  cleanups.splice(0).forEach((fn) => fn());
  document.body.innerHTML = "";
  const said = [...errors.mock.calls, ...warnings.mock.calls].map((call) => String(call[0]).slice(0, 300));
  errors.mockRestore();
  warnings.mockRestore();
  expect(said).toEqual([]);
});
function show(shell: Shell, node: VChild | VChild[]) {
  const el = document.body.appendChild(document.createElement("div"));
  let draw: (next: VChild | VChild[]) => void;
  if (shell === "react") {
    let root!: Root;
    act(() => {
      root = createRoot(el);
      root.render(render(node));
    });
    cleanups.push(() => act(() => root.unmount()));
    draw = (next) => act(() => root.render(render(next)));
  } else {
    const props = reactive({ node });
    const instance = mount(View, { target: el, props });
    flushSync();
    cleanups.push(() => unmount(instance));
    draw = (next) => {
      props.node = next;
      flushSync();
    };
  }
  return { el, draw };
}

/** A tree a renderer can take: every node has a string tag, plain attrs, string or node children. */
function valid(node: VChild, path = "root"): string[] {
  if (typeof node === "string") return [];
  const out: string[] = [];
  if (node === null || typeof node !== "object") return [`${path}: child is ${String(node)}`];
  if (typeof node.tag !== "string") out.push(`${path}: tag ${String(node.tag)}`);
  for (const [k, v] of Object.entries(node.attrs ?? {}))
    if (typeof v !== "string" && typeof v !== "number") out.push(`${path}@${k}: ${typeof v}`);
    else if (typeof v === "number" && !Number.isFinite(v)) out.push(`${path}@${k}: ${v}`);
  if (!Array.isArray(node.children)) out.push(`${path}: no children`);
  else node.children.forEach((c, i) => out.push(...valid(c, `${path}/${node.tag}[${i}]`)));
  return out;
}
const tool = (more: Partial<ChatTool> = {}): ChatTool => ({
  kind: "tool",
  id: "t1",
  toolCallId: "c1",
  title: "Edit src/a.ts",
  toolKind: "edit",
  status: "done",
  reported: "done",
  content: [],
  locations: [],
  ...more,
});
const message = (parts: ChatPart[] | string, more: Partial<ChatMessage> = {}): ChatMessage => ({
  kind: "message",
  id: "m1",
  from: "agent",
  parts: typeof parts === "string" ? [{ type: "text", text: parts }] : parts,
  ...more,
});

const HOSTILE = [
  "",
  " ",
  "<script>alert(1)</script><img src=x onerror=alert(1)>",
  '"><svg onload=alert(1)>',
  "&amp; &lt; &#x3c;",
  "x".repeat(100_000),
  "مرحبا بالعالم ‮evil‬ שלום",
  "👩‍👩‍👧‍👦🏳️‍🌈😀".repeat(50),
  "line1\r\nline2\rline3\n\n\n",
  "\u0000\u0001\u001b[31mred\u001b[0m",
  "__proto__",
  "constructor",
  "```\nunclosed",
  "# heading\n\n| a | b |\n|---|---|\n| 1 | 2 |",
  "[x](javascript:alert(1)) ![y](javascript:alert(1)) <a href='javascript:alert(1)'>z</a>",
];

describe("hostile text in every slot", () => {
  it.each(HOSTILE.map((s, i) => [i, s] as const))("string #%d draws a valid tree and no live markup", (_i, s) => {
    const views: (VNode | null)[] = [
      chatMessage({ message: message(s, { from: "user" }) }),
      chatMessage({ message: message(s) }),
      chatMessage({ message: message(s, { live: true, dropped: true }) }),
      chatMessage({
        message: message([
          { type: "link", href: s, label: s, detail: s },
          { type: "link", href: "https://example.com/", label: s, detail: s },
          { type: "image", src: s, alt: s },
          { type: "file", name: s, text: s, mime: s },
          { type: "file", name: s },
          { type: "other", label: s },
        ]),
      }),
      chatThought({ thought: { kind: "thought", id: "th1", text: s, live: true } }),
      chatTool({
        tool: tool({
          title: s,
          toolKind: s,
          note: s,
          content: [
            { type: "parts", parts: [{ type: "text", text: s }] },
            { type: "diff", path: s, oldText: s, newText: s + "\nmore" },
            { type: "diff", path: s, oldText: null, newText: s },
          ],
          locations: [{ path: s, line: 3 }, { path: s }],
          input: { [s]: s },
          output: s,
        }),
      }),
      chatTool({ tool: tool({ title: s, output: s, toolKind: "execute", status: "running" }) }),
      chatPlan({ entries: [{ title: s, status: "running", priority: "high" }] }),
      chatMore({ id: s, label: s, detail: s }),
    ];
    for (const view of views) {
      if (!view) continue;
      expect(valid(view)).toEqual([]);
      const html = toHtml(view);
      const dom = document.createElement("div");
      dom.innerHTML = html;
      expect(dom.querySelector("script, [onerror], [onload], svg[onload]")).toBeNull();
      for (const a of dom.querySelectorAll("a")) expect(a.getAttribute("href")).toMatch(/^(https?:|mailto:|[^:]*$)/i);
      expect(html).not.toMatch(/\bNaN\b(?![^<]*<\/(code|pre|span|p|div)>)/);
    }
  });
});

describe("accessible names survive empty text", () => {
  it("a link with no label still has a name", () => {
    const view = chatPart({ part: { type: "link", href: "https://example.com/a", label: "" }, id: "m1" });
    const dom = document.createElement("div");
    dom.innerHTML = toHtml(view);
    const a = dom.querySelector("a")!;
    expect(a.textContent!.trim()).not.toBe("");
  });
  it("a file with no name still has a name on its summary", () => {
    const view = chatPart({ part: { type: "file", name: "", text: "abc" }, id: "m1" });
    const dom = document.createElement("div");
    dom.innerHTML = toHtml(view);
    expect(dom.querySelector("summary")!.textContent!.trim()).not.toBe("");
  });
  it("a tool with no title still has a visible word", () => {
    const view = chatTool({ tool: tool({ title: "", input: { a: 1 } }) });
    const dom = document.createElement("div");
    dom.innerHTML = toHtml(view);
    const title = dom.querySelector("[data-part=title]")!;
    expect(title.textContent!.trim()).not.toBe("");
  });
});

describe("null and wrong types where a restored state may hold them", () => {
  it("does not throw and draws a valid tree", () => {
    const bad = (v: unknown) => v as never;
    const views = [
      () => chatMessage({ message: message([{ type: "text", text: bad(null) }]) }),
      () => chatMessage({ message: message([{ type: "text", text: bad(null) }], { from: "user" }) }),
      () => chatMessage({ message: message([{ type: "text", text: bad({ a: 1 }) }], { from: "user" }) }),
      () => chatMessage({ message: message([{ type: "text", text: bad(42) }]) }),
      () => chatMessage({ message: message([{ type: "link", href: bad(null), label: bad(null), detail: bad(null) }]) }),
      () => chatMessage({ message: message([{ type: "link", href: bad({}), label: bad({ x: 1 }) }]) }),
      () => chatMessage({ message: message([{ type: "image", src: bad(null), alt: bad(null) }]) }),
      () => chatMessage({ message: message([{ type: "image", src: bad({}), alt: bad({}) }]) }),
      () => chatMessage({ message: message([{ type: "file", name: bad(null), text: bad(null) }]) }),
      () => chatMessage({ message: message([{ type: "file", name: bad({}), text: "abc" }]) }),
      () => chatMessage({ message: message([{ type: "other", label: bad({}) }]) }),
      () => chatMessage({ message: message(bad("just a string")) }),
      () => chatThought({ thought: { kind: "thought", id: "th", text: bad(null) } }),
      () => chatThought({ thought: { kind: "thought", id: "th", text: bad({}) } }),
      () =>
        chatTool({
          tool: tool({
            title: bad(null),
            toolKind: bad(null),
            status: bad(null),
            note: bad(null),
            content: bad(null),
            locations: bad(null),
            input: null,
            output: null,
          }),
        }),
      () =>
        chatTool({
          tool: tool({
            title: bad({}),
            toolKind: bad({}),
            note: bad({}),
            content: [
              { type: "diff", path: bad(null), oldText: null, newText: bad(null) },
              { type: "diff", path: bad({}), oldText: bad(5), newText: bad({}) },
              { type: "parts", parts: [{ type: "text", text: bad({}) }, { type: "link", href: bad(1), label: bad(2) }] },
            ],
            locations: [{ path: bad(null), line: bad("7") }, { path: bad({}), line: bad(null) }, bad("str"), bad(5)],
            input: () => 1,
            output: Symbol("x"),
          }),
        }),
      () => chatPlan({ entries: [{ title: bad(null), status: bad(null) }, bad(null), { title: bad({}), status: "running" }] }),
      () => chatPlan({ entries: bad("nope") }),
    ];
    const problems: string[] = [];
    for (const [i, make] of views.entries()) {
      let view: VNode | null = null;
      try {
        view = make();
      } catch (e) {
        problems.push(`view ${i} threw ${String(e)}`);
        continue;
      }
      if (view) problems.push(...valid(view).map((p) => `view ${i}: ${p}`));
      try {
        if (view && valid(view).length === 0) toHtml(view);
      } catch (e) {
        problems.push(`view ${i} toHtml threw ${String(e)}`);
      }
    }
    expect(problems).toEqual([]);
  });
  it("planProgress with holes", () => {
    expect(() => planProgress([null as never, { title: "a", status: "done" }])).not.toThrow();
  });
  it("toolNeedsAttention with holes", () => {
    expect(() => toolNeedsAttention(tool(), [null as never, tool()])).not.toThrow();
    expect(() => toolNeedsAttention(tool(), undefined as never)).not.toThrow();
  });
});

describe("a tool through all six statuses keeps its disclosure and the reader's choice", () => {
  const draw = (status: Status, extra: Partial<ChatTool> = {}, q = false) =>
    h(
      "ol",
      null,
      h(
        "li",
        { key: "t1" },
        chatTool(
          {
            tool: tool({
              status,
              reported: status,
              content: [{ type: "diff", path: "src/a.ts", oldText: "a\n", newText: "b\n" }],
              input: { a: 1 },
              ...extra,
            }),
          },
          { questions: q ? [h("section", { key: "q1", "data-question": "q1" }, "Allow?")] : [] },
        ),
      ),
    );
  it.each(SHELLS)("%s: same node across every status; reader-opened stays open; reader-closed stays closed", (shell) => {
    const order: Status[] = ["queued", "running", "blocked", "running", "failed", "idle", "done", "queued"];
    const { el, draw: redraw } = show(shell, draw("queued"));
    const details = el.querySelector<HTMLDetailsElement>("[data-tool=t1] > details")!;
    expect(details.open).toBe(false);
    const inner = details.querySelector<HTMLDetailsElement>("details")!;
    // the reader opens the tool and its raw input
    details.open = true;
    inner.open = true;
    for (const status of order) {
      redraw(draw(status));
      expect(el.querySelector("[data-tool=t1] > details"), status).toBe(details);
      expect(details.open, status).toBe(true);
      expect(details.querySelector("details"), status).toBe(inner);
      expect(inner.open, status).toBe(true);
      expect(el.querySelectorAll(".animate-belt").length).toBe(status === "running" ? 1 : 0);
      expect(el.querySelector("[data-tool=t1]")!.getAttribute("data-status")).toBe(status);
    }
    // the reader closes a blocked tool: a redraw while still blocked must not reopen it
    redraw(draw("blocked"));
    expect(details.open).toBe(true);
    details.open = false;
    redraw(draw("blocked", { title: "Edit src/a.ts again" }));
    expect(details.open).toBe(false);
    redraw(draw("blocked", {}, true));
    expect(details.open).toBe(false);
    // answered: running again; then a failure asks again? (blocked → running → failed is a new request only if the request went away)
    redraw(draw("running", {}, true));
    expect(details.open).toBe(false);
    expect(el.querySelector("[data-question]")!.closest("details")).toBeNull();
  });

  it.each(SHELLS)("%s: a tool that gains evidence later, and auto-open on blocked", (shell) => {
    const bare = (status: Status, more: Partial<ChatTool> = {}) =>
      h("ol", null, h("li", { key: "t1" }, chatTool({ tool: tool({ status, reported: status, ...more }) })));
    const { el, draw: redraw } = show(shell, bare("queued"));
    expect(el.querySelector("details")).toBeNull();
    const root = el.querySelector("[data-tool=t1]")!;
    redraw(bare("running", { input: { command: "ls" } }));
    expect(el.querySelector("[data-tool=t1]")).toBe(root);
    const details = el.querySelector<HTMLDetailsElement>("[data-tool=t1] > details")!;
    expect(details.open).toBe(false);
    redraw(bare("blocked", { input: { command: "ls" } }));
    expect(el.querySelector("[data-tool=t1] > details")).toBe(details);
    expect(details.open).toBe(true);
    redraw(bare("running", { input: { command: "ls" } }));
    expect(details.open).toBe(true);
    redraw(bare("done", { input: { command: "ls" }, output: "a\nb" }));
    expect(el.querySelector("[data-tool=t1] > details")).toBe(details);
    expect(details.open).toBe(true);
    expect(details.querySelector("pre")!.textContent).toBe("a\nb");
  });

  it.each(SHELLS)("%s: thought live to settled keeps node and open state; plan keeps node", (shell) => {
    const th = (live: boolean, text: string): ChatThought => ({ kind: "thought", id: "th1", text, live });
    const plan = (entries: ChatPlanEntry[]) => chatPlan({ entries })!;
    const all = (live: boolean, text: string, entries: ChatPlanEntry[]) =>
      h("div", null, h("div", { key: "a" }, chatThought({ thought: th(live, text) })), h("div", { key: "b" }, plan(entries)));
    const { el, draw: redraw } = show(
      shell,
      all(true, "Look", [
        { title: "One", status: "running" },
        { title: "Two", status: "queued" },
      ]),
    );
    const [thought, strip] = Array.from(el.querySelectorAll<HTMLDetailsElement>("details"));
    expect(el.querySelectorAll(".animate-blink").length).toBe(1);
    thought.open = true;
    strip.open = true;
    redraw(
      all(true, "Look at the tests", [
        { title: "One", status: "done" },
        { title: "Two", status: "running" },
      ]),
    );
    redraw(
      all(false, "Look at the tests first.", [
        { title: "One", status: "done" },
        { title: "Two", status: "done" },
        { title: "Three", status: "queued", priority: "high" },
      ]),
    );
    const [thought2, strip2] = Array.from(el.querySelectorAll<HTMLDetailsElement>("details"));
    expect(thought2).toBe(thought);
    expect(strip2).toBe(strip);
    expect(thought.open && strip.open).toBe(true);
    expect(el.querySelectorAll(".animate-blink").length).toBe(0);
    expect(thought.querySelector("[data-part=label]")!.textContent).toBe("Thought");
    expect(strip.querySelectorAll("li").length).toBe(3);
    expect(strip.querySelector("[aria-current]")).toBeNull();
  });

  it.each(SHELLS)("%s: a live message streaming keeps earlier blocks; attachments keep their nodes", (shell) => {
    const m = (text: string, live: boolean, parts: ChatPart[] = []) =>
      h("div", null, chatMessage({ message: message([{ type: "text", text }, ...parts], { live }) }));
    const { el, draw: redraw } = show(shell, m("First paragraph.\n\nSecond par", true));
    const first = el.querySelector("p")!;
    redraw(m("First paragraph.\n\nSecond paragraph grows.\n\n```ts\nconst a", true));
    expect(el.querySelector("p")).toBe(first);
    expect(el.querySelectorAll(".animate-blink").length).toBe(1);
    redraw(m("First paragraph.\n\nSecond paragraph grows.\n\n```ts\nconst a = 1;\n```\n", true, [{ type: "file", name: "a.ts", text: "x" }]));
    expect(el.querySelectorAll(".animate-blink").length).toBe(1);
    redraw(m("First paragraph.\n\nSecond paragraph grows.\n\n```ts\nconst a = 1;\n```\n", false, [{ type: "file", name: "a.ts", text: "x" }]));
    expect(el.querySelector("p")).toBe(first);
    expect(el.querySelectorAll(".animate-blink").length).toBe(0);
  });

  it.each(SHELLS)("%s: 30 nested levels mount, and same html as toHtml", (shell) => {
    let inner: VNode | null = null;
    for (let depth = 30; depth >= 1; depth--) {
      inner = chatTool(
        { tool: tool({ id: `t${depth}`, title: `Level ${depth}`, status: depth === 30 ? "failed" : "running", output: depth === 30 ? "boom" : undefined }), nested: depth > 1 },
        { children: inner ? [{ ...inner, key: `t${depth + 1}` }] : [], open: true },
      );
    }
    const { el } = show(shell, inner!);
    expect(el.querySelectorAll("[data-tool]").length).toBe(30);
    for (const d of el.querySelectorAll<HTMLDetailsElement>("[data-tool] > details")) expect(d.open).toBe(true);
    const want = document.createElement("div");
    want.innerHTML = toHtml(inner!);
    expect(el.textContent).toBe(want.textContent);
    expect(el.querySelectorAll("*").length).toBe(want.querySelectorAll("*").length);
  });
});

describe("toolNeedsAttention on a deep chain and many tools", () => {
  it("handles 5000 tools in a chain quickly", () => {
    const items: ChatItem[] = [];
    for (let i = 0; i < 5000; i++) items.push(tool({ id: `t${i}`, parentId: i ? `t${i - 1}` : undefined, status: i === 4999 ? "failed" : "running" }));
    const t0 = performance.now();
    expect(toolNeedsAttention(items[0] as ChatTool, items)).toBe(true);
    expect(performance.now() - t0).toBeLessThan(100);
  });
});

describe("clampLines properties", () => {
  it("random texts: kept text is a suffix/prefix within limits, hidden never negative, whole when fits", () => {
    let seed = 7;
    const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff), seed / 0x7fffffff);
    const alphabet = ["a", "b", "\n", "\n", "😀", "\r\n", " ", "é"];
    for (let run = 0; run < 3000; run++) {
      const len = Math.floor(rnd() * 40);
      let s = "";
      for (let i = 0; i < len; i++) s += alphabet[Math.floor(rnd() * alphabet.length)];
      const lines = 1 + Math.floor(rnd() * 5);
      const bytes = 1 + Math.floor(rnd() * 20);
      for (const keep of ["start", "end"] as const) {
        const out = clampLines(s, { lines, bytes, keep });
        const ctx = JSON.stringify({ s, lines, bytes, keep, out });
        expect(out.hidden, ctx).toBeGreaterThanOrEqual(0);
        if (out.hidden === 0) expect(out.text, ctx).toBe(s);
        else {
          const body = s.endsWith("\n") ? s.slice(0, -1) : s;
          if (keep === "start") expect(body.startsWith(out.text), ctx).toBe(true);
          else expect(body.endsWith(out.text), ctx).toBe(true);
          expect(out.text.length, ctx).toBeLessThanOrEqual(bytes + 1);
          expect(out.text.split("\n").length, ctx).toBeLessThanOrEqual(lines);
          expect(out.text.length, ctx).toBeLessThan(s.length);
          // no lone surrogate at the cut
          expect(/^[\udc00-\udfff]/.test(out.text), ctx).toBe(false);
          expect(/[\ud800-\udbff]$/.test(out.text), ctx).toBe(false);
        }
        // fits → whole
        const body = s.endsWith("\n") ? s.slice(0, -1) : s;
        if (body.length <= bytes && body.split("\n").length <= lines) expect(out.hidden, ctx).toBe(0);
      }
    }
  });
});
