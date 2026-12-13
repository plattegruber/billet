// Text from an agent is read to be decided on. A mark that reorders letters would let one name be shown as another.
import { describe, expect, it } from "vitest";
import { chatPlan } from "../src/core/chat/chat-plan";
import { chatQuestion } from "../src/core/chat/chat-question";
import { chatTool } from "../src/core/chat/chat-tool";
import type { ChatQuestion, ChatTool } from "../src/core/chat/chat-model";
import { codeBlock } from "../src/core/ui/code-block";
import { diff } from "../src/core/ui/diff";
import { markdown } from "../src/core/ui/markdown";
import { showMarks } from "../src/core/ui/marks";
import { schemaFields } from "../src/core/ui/schema-fields";
import { schemaForm } from "../src/core/ui/schema-form";
import { toHtml, type VNode } from "../src/core/vnode";

const RLO = "‮";
const TURNS = ["‪", "‫", "‬", "‭", "‮", "⁦", "⁧", "⁨", "⁩"];
const sneaky = `Read a${RLO}gnp.exe`;
const clean = (node: VNode | null): string => {
  expect(node).not.toBeNull();
  const html = toHtml(node as VNode);
  for (const mark of TURNS) expect(html, `U+${mark.charCodeAt(0).toString(16)}`).not.toContain(mark);
  return html;
};

describe("showMarks", () => {
  it("writes out every mark that turns the order of letters around, and nothing else", () => {
    expect(showMarks(sneaky)).toBe("Read a<U+202E>gnp.exe");
    expect(showMarks(TURNS.join(""))).toBe("<U+202A><U+202B><U+202C><U+202D><U+202E><U+2066><U+2067><U+2068><U+2069>");
    // right-to-left text, its own direction marks and the joiners inside an emoji are ordinary writing
    const plain = "שלום ‏(ok)‎ عربي 👨‍👩‍👧 é ​";
    expect(showMarks(plain)).toBe(plain);
    expect(showMarks("")).toBe("");
  });
});

describe("where the reader decides, such a mark is shown and never obeyed", () => {
  const tool = (more: Partial<ChatTool> = {}): ChatTool => ({
    kind: "tool",
    id: "t1",
    toolCallId: "c1",
    title: sneaky,
    toolKind: "execute",
    status: "blocked",
    reported: "running",
    content: [],
    locations: [],
    ...more,
  });
  const question = (more: Partial<ChatQuestion>): ChatQuestion =>
    ({ kind: "question", id: "q1", title: sneaky, status: "blocked", ...more }) as ChatQuestion;

  it("a tool: its title, its note, its locations, the change it wants to make and what it printed", () => {
    const html = clean(
      chatTool({
        tool: tool({
          note: `Stopped${RLO}`,
          locations: [{ path: `src/${RLO}a.ts`, line: 3 }],
          content: [
            { type: "diff", path: `src/${RLO}a.ts`, oldText: "a\n", newText: `b${RLO}\n` },
            { type: "parts", parts: [{ type: "text", text: "```\nrm " + RLO + "x\n```" }] },
          ],
          output: `done${RLO}`,
        }),
      }),
    );
    expect(html).toContain("Read a&lt;U+202E&gt;gnp.exe");
    expect(html).toContain("b&lt;U+202E&gt;");
  });
  it("a question: its title, its detail, its options, and the answer it records", () => {
    const options = [{ id: "allow", label: `Allow${RLO} once`, intent: "allow" as const }];
    const open = clean(
      chatQuestion({
        idPrefix: "c",
        question: question({ detail: `in ${RLO}/tmp`, ask: { type: "options", options } }),
      }),
    );
    expect(open).toContain("Allow&lt;U+202E&gt; once");
    expect(open).toContain("Read a&lt;U+202E&gt;gnp.exe");
    clean(
      chatQuestion({
        idPrefix: "c",
        question: question({
          ask: { type: "options", options },
          status: "done",
          outcome: "answered",
          answerLabel: `Allow${RLO} once`,
        }),
      }),
    );
  });
  it("a form: labels, hints, option titles and descriptions, as cards and as a native list", () => {
    const many = Array.from({ length: 9 }, (_, n) => ({ const: `v${n}`, title: `Option ${RLO}${n}` }));
    const fields = schemaFields({
      type: "object",
      properties: {
        name: { type: "string", title: `Name${RLO}`, description: `Your ${RLO}name` },
        pick: { type: "string", title: "Pick", oneOf: [{ const: "a", title: `A${RLO}`, description: `first${RLO}` }] },
        long: { type: "string", title: "Long", oneOf: many },
      },
    });
    const html = clean(schemaForm({ fields, idPrefix: "f" }));
    expect(html).toContain("Name&lt;U+202E&gt;");
    expect(html).toContain("Option &lt;U+202E&gt;8");
    clean(schemaForm({ fields: fields.slice(0, 1), idPrefix: "f", label: `Which${RLO}?` }));
  });
  it("a plan entry, a diff and a block of code", () => {
    clean(chatPlan({ entries: [{ title: `Step${RLO} one`, status: "running" }] }));
    const changed = clean(diff({ path: `a${RLO}.ts`, oldText: "x\n", newText: `y${RLO}\n` }));
    expect(changed).toContain('aria-label="Changes to a&lt;U+202E&gt;.ts"');
    expect(clean(codeBlock({ code: `ls ${RLO}-la`, title: `run${RLO}.sh` }))).toContain("ls &lt;U+202E&gt;-la");
  });
});

describe("markdown links", () => {
  it("a link to another site opens beside the app, also when it leaves the scheme to the page", () => {
    const html = toHtml(markdown({ text: "[a](https://a.example) [b](//b.example/x) [c](/local) [d](#here)" }));
    expect(html.match(/target="_blank"/g)).toHaveLength(2);
    expect(html).toMatch(/href="\/\/b\.example\/x"[^>]*target="_blank"/);
  });
});
