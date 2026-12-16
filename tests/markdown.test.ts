// @vitest-environment jsdom
// The Markdown reader: what it understands, what it refuses, and that half-arrived text always draws.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { flushSync, mount, unmount } from "svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import { toHtml, type VChild, type VNode } from "../src/core/vnode";
import {
  markdown,
  markdownParser,
  parseMarkdown,
  safeHref,
  safeImageSrc,
  type MarkdownProps,
} from "../src/core/ui/markdown";
import { Markdown } from "../src/react/markdown";
import SvelteMarkdown from "../src/svelte/Markdown.svelte";
import { reactive } from "./fixtures/props.svelte";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/* ── reading a VNode tree ──────────────────────────────────────────────────── */

function walk(node: VChild, visit: (node: VNode) => void) {
  if (typeof node === "string") return;
  visit(node);
  node.children.forEach((child) => walk(child, visit));
}
function all(node: VNode, tag: string): VNode[] {
  const out: VNode[] = [];
  walk(node, (n) => n.tag === tag && out.push(n));
  return out;
}
const textOf = (node: VChild): string => (typeof node === "string" ? node : node.children.map(textOf).join(""));

const VOID = new Set(["br", "hr", "img", "input"]);
/** Compact markup without classes, for exact comparisons. Text is NOT escaped: `<` in a result came from a tag. */
function show(node: VChild): string {
  if (typeof node === "string") return node;
  const attrs = Object.entries(node.attrs)
    .filter(([name]) => name !== "class")
    .map(([name, value]) => (value === "" ? ` ${name}` : ` ${name}="${value}"`))
    .join("");
  const open = `<${node.tag}${attrs}>`;
  return VOID.has(node.tag) ? open : `${open}${node.children.map(show).join("")}</${node.tag}>`;
}
const md = (text: string, props: Partial<MarkdownProps> = {}) => markdown({ text, ...props });
/** The blocks of `text`, drawn. */
const body = (text: string, props: Partial<MarkdownProps> = {}) => md(text, props).children.map(show).join("");
/** What is inside the single paragraph `text` makes. */
function inline(text: string): string {
  const root = md(text);
  expect(root.children.length, `"${text}" is one block`).toBe(1);
  const p = root.children[0] as VNode;
  expect(p.tag).toBe("p");
  return p.children.map(show).join("");
}
const link = (href: string, text: string, more = "") =>
  `<a href="${href}"${more} rel="noreferrer"${/^https?:/i.test(href) ? ' target="_blank"' : ""}>${text}</a>`;
const kinds = (text: string) => parseMarkdown(text).map((block) => block.kind);
const keys = (root: VNode) => root.children.map((child) => (child as VNode).key);
const cursors = (root: VNode) => all(root, "span").filter((span) => span.attrs["data-part"] === "cursor");

/* ── blocks ────────────────────────────────────────────────────────────────── */

describe("parseMarkdown blocks", () => {
  it("returns nothing for nothing", () => {
    expect(parseMarkdown("")).toEqual([]);
    expect(parseMarkdown("\n\n  \n")).toEqual([]);
    expect(parseMarkdown(undefined as unknown as string)).toEqual([]);
  });

  it("splits paragraphs at blank lines and keeps a line end inside one as a soft break", () => {
    expect(parseMarkdown("one\ntwo\n\nthree")).toEqual([
      { kind: "paragraph", children: [{ kind: "text", text: "one\ntwo" }] },
      { kind: "paragraph", children: [{ kind: "text", text: "three" }] },
    ]);
  });

  it("drops a byte order mark and replaces a NUL, so neither hides the first block or reaches the page", () => {
    const BOM = String.fromCharCode(0xfeff);
    expect(parseMarkdown(`${BOM}# T`)).toEqual(parseMarkdown("# T"));
    expect(kinds(`${BOM}- a`)).toEqual(["list"]);
    expect(parseMarkdown(BOM)).toEqual([]);
    const NUL = String.fromCharCode(0);
    expect(textOf(md(`a${NUL}b`))).toBe(`a${String.fromCharCode(0xfffd)}b`);
  });

  it("reads Windows line ends like any other", () => {
    const text = "# T\n\n- a\n- b\n\n```\ncode\n```\n\nline  \nnext";
    expect(parseMarkdown(text.replace(/\n/g, "\r\n"))).toEqual(parseMarkdown(text));
  });

  it("reads # headings one to four deep and clamps deeper ones to four", () => {
    const blocks = parseMarkdown("# a\n## b\n### c\n#### d\n##### e\n###### f");
    expect(blocks.map((block) => block.kind === "heading" && block.depth)).toEqual([1, 2, 3, 4, 4, 4]);
  });

  it("needs a space after the #, takes at most six, and drops a closing run", () => {
    expect(kinds("#tag")).toEqual(["paragraph"]);
    expect(kinds("####### seven")).toEqual(["paragraph"]);
    expect(parseMarkdown("## Title ##")).toEqual([
      { kind: "heading", depth: 2, children: [{ kind: "text", text: "Title" }] },
    ]);
    expect(parseMarkdown("# C# and F#")).toEqual([
      { kind: "heading", depth: 1, children: [{ kind: "text", text: "C# and F#" }] },
    ]);
  });

  it("keeps fenced code verbatim and reads the language from the info string", () => {
    expect(parseMarkdown('```ts title="a.ts"\nconst a = "<b>*x*</b>";\n\n  indented\n```\nafter')).toEqual([
      { kind: "code", code: 'const a = "<b>*x*</b>";\n\n  indented', language: "ts" },
      { kind: "paragraph", children: [{ kind: "text", text: "after" }] },
    ]);
  });

  it("reads ~~~ fences, and a fence closes only on its own kind and length", () => {
    expect(parseMarkdown("~~~\n```\nstill code\n~~~")).toEqual([{ kind: "code", code: "```\nstill code" }]);
    expect(parseMarkdown("````\n```\ninner\n```\n````")).toEqual([{ kind: "code", code: "```\ninner\n```" }]);
  });

  it("does not open a fence when the line has another backtick after the run: that is a code span", () => {
    expect(body("```not a fence``` here\n\nnext")).toBe("<p><code>not a fence</code> here</p><p>next</p>");
    // a tilde fence has no such rule
    expect(parseMarkdown("~~~a`b\ncode\n~~~")).toEqual([{ kind: "code", code: "code", language: "a`b" }]);
  });

  it("takes the indent of the opening fence off every line of the block", () => {
    expect(parseMarkdown("  ```\n  a\n    b\n  ```")).toEqual([{ kind: "code", code: "a\n  b" }]);
  });

  it("reads indented code, blank lines inside it included, but not inside a paragraph", () => {
    expect(parseMarkdown("    a\n\n      b\n\nafter")).toEqual([
      { kind: "code", code: "a\n\n  b" },
      { kind: "paragraph", children: [{ kind: "text", text: "after" }] },
    ]);
    expect(kinds("a paragraph\n    that wraps")).toEqual(["paragraph"]);
    expect(parseMarkdown("\tby tab")).toEqual([{ kind: "code", code: "by tab" }]);
  });

  it("reads block quotes, nested ones and lazy continuation lines", () => {
    expect(parseMarkdown("> a\n> > b\nlazy\n\nout")).toEqual([
      {
        kind: "quote",
        children: [
          { kind: "paragraph", children: [{ kind: "text", text: "a" }] },
          { kind: "quote", children: [{ kind: "paragraph", children: [{ kind: "text", text: "b\nlazy" }] }] },
        ],
      },
      { kind: "paragraph", children: [{ kind: "text", text: "out" }] },
    ]);
  });

  it("ends a quote where a line without the mark cannot continue a paragraph", () => {
    expect(kinds("> ```\n> code\n> ```\nnot quoted")).toEqual(["quote", "paragraph"]);
    expect(kinds("> a\n- list")).toEqual(["quote", "list"]);
  });

  it("ends a quote at a line that is a list marker, even one that could not interrupt a paragraph", () => {
    expect(body("> text\n10. item")).toBe('<blockquote><p>text</p></blockquote><ol start="10"><li>item</li></ol>');
    expect(body("> - a\n-")).toBe("<blockquote><ul><li>a</li></ul></blockquote><ul><li></li></ul>");
  });

  it("does not take an empty item for an open paragraph", () => {
    expect(body("1. -\n  text")).toBe("<ol><li><ul><li></li></ul></li></ol><p>text</p>");
    expect(body("> *\nmore")).toBe("<blockquote><ul><li></li></ul></blockquote><p>more</p>");
    // only at the very end of the text is a lone star still a word being typed
    expect(body("> *")).toBe("<blockquote><p>*</p></blockquote>");
  });

  it("measures a tab after a quote mark or a list marker from where it sits", () => {
    expect(body(">\tquoted")).toBe("<blockquote><p>quoted</p></blockquote>");
    expect(body("   >\tquoted")).toBe("<blockquote><p>quoted</p></blockquote>");
    expect(body("-\titem")).toBe("<ul><li>item</li></ul>");
    expect(body("1.\titem")).toBe("<ol><li>item</li></ol>");
    expect(body("- \t item")).toBe("<ul><li>item</li></ul>");
    expect(body("-\titem\n\n\tmore")).toBe("<ul><li><p>item</p><p>more</p></li></ul>");
    // on its own a tab is still four columns: code
    expect(kinds("\tcode")).toEqual(["code"]);
    expect(parseMarkdown(">\t\tcode")).toEqual([{ kind: "quote", children: [{ kind: "code", code: "code" }] }]);
  });

  it("puts other blocks inside a quote", () => {
    const [quote] = parseMarkdown("> # T\n> - a\n> - b\n>\n> ```\n> x\n> ```");
    expect(quote.kind === "quote" && quote.children.map((block) => block.kind)).toEqual(["heading", "list", "code"]);
  });

  it("reads a tight unordered list", () => {
    expect(parseMarkdown("- a\n- b\n* c")).toEqual([
      {
        kind: "list",
        ordered: false,
        tight: true,
        items: [
          { children: [{ kind: "paragraph", children: [{ kind: "text", text: "a" }] }] },
          { children: [{ kind: "paragraph", children: [{ kind: "text", text: "b" }] }] },
        ],
      },
      // another bullet character starts another list
      { kind: "list", ordered: false, tight: true, items: [expect.anything()] },
    ]);
  });

  it("reads ordered lists with their start number and both delimiters", () => {
    const [dots, parens] = parseMarkdown("7. a\n8. b\n1) c");
    expect(dots).toMatchObject({ kind: "list", ordered: true, start: 7, tight: true });
    expect(dots.kind === "list" && dots.items.length).toBe(2);
    expect(parens).toMatchObject({ kind: "list", ordered: true, start: 1 });
  });

  it("nests lists by indent", () => {
    const [list] = parseMarkdown("- a\n  - b\n    1. c\n  - d\n- e");
    if (list.kind !== "list") throw new Error("not a list");
    expect(list.items.length).toBe(2);
    const inner = list.items[0].children[1];
    if (inner.kind !== "list") throw new Error("no nested list");
    expect(inner.items.length).toBe(2);
    expect(inner.items[0].children[1]).toMatchObject({ kind: "list", ordered: true });
  });

  it("calls a list loose when a blank line separates items or blocks inside one", () => {
    const tight = (text: string) => parseMarkdown(text).map((block) => block.kind === "list" && block.tight);
    expect(tight("- a\n- b")).toEqual([true]);
    expect(tight("- a\n\n- b")).toEqual([false]);
    expect(tight("- a\n\n  second paragraph\n- b")).toEqual([false]);
    // a blank line inside a nested list loosens that list, not its parent
    const [outer] = parseMarkdown("- a\n  - b\n\n  - c\n- d");
    if (outer.kind !== "list") throw new Error("not a list");
    expect(outer.tight).toBe(true);
    expect(outer.items[0].children[1]).toMatchObject({ kind: "list", tight: false });
  });

  it("keeps a continuation paragraph and a code block inside their item", () => {
    const [list, after] = parseMarkdown("1. a\n\n   more\n\n   ```\n   code\n   ```\n2. b\n\nafter");
    if (list.kind !== "list") throw new Error("not a list");
    expect(list.items[0].children.map((block) => block.kind)).toEqual(["paragraph", "paragraph", "code"]);
    expect(list.items[0].children[2]).toEqual({ kind: "code", code: "code" });
    expect(list.items.length).toBe(2);
    expect(after.kind).toBe("paragraph");
  });

  it("lets a list interrupt a paragraph only when it is a bullet or starts at 1", () => {
    expect(kinds("text\n- item")).toEqual(["paragraph", "list"]);
    expect(kinds("text\n1. item")).toEqual(["paragraph", "list"]);
    expect(kinds("It was\n1984. A year")).toEqual(["paragraph"]);
  });

  it("reads task items and leaves other brackets alone", () => {
    const [list] = parseMarkdown("- [ ] open\n- [x] done\n- [X] also\n- [y] no\n- [ ]no");
    if (list.kind !== "list") throw new Error("not a list");
    expect(list.items.map((item) => item.checked)).toEqual([false, true, true, undefined, undefined]);
    expect(list.items[0].children).toEqual([{ kind: "paragraph", children: [{ kind: "text", text: "open" }] }]);
    expect(list.items[3].children).toEqual([{ kind: "paragraph", children: [{ kind: "text", text: "[y] no" }] }]);
  });

  it("reads thematic breaks in every spelling and nothing shorter", () => {
    expect(kinds("---\n\n***\n\n___\n\n- - -\n\n*  *  *")).toEqual(["rule", "rule", "rule", "rule", "rule"]);
    expect(kinds("--")).toEqual(["paragraph"]);
    expect(kinds("text\n---")).toEqual(["paragraph", "rule"]);
  });

  it("reads a table with alignment, inline marks, short and long rows and an escaped pipe", () => {
    const [table] = parseMarkdown(
      "| L | C | R | N |\n|:--|:-:|--:|---|\n| a | **b** |\n| 1 | 2 | 3 | 4 | 5 |\n| x \\| y |",
    );
    if (table.kind !== "table") throw new Error("not a table");
    expect(table.align).toEqual(["left", "center", "right", null]);
    expect(table.head.map((cell) => cell[0])).toEqual(["L", "C", "R", "N"].map((text) => ({ kind: "text", text })));
    expect(table.rows.map((row) => row.length)).toEqual([4, 4, 4]);
    expect(table.rows[0][1]).toEqual([{ kind: "strong", children: [{ kind: "text", text: "b" }] }]);
    expect(table.rows[0][3]).toEqual([]);
    expect(table.rows[1][3]).toEqual([{ kind: "text", text: "4" }]);
    expect(table.rows[2][0]).toEqual([{ kind: "text", text: "x | y" }]);
  });

  it("reads a table written without outer pipes, after a paragraph, up to the next blank line", () => {
    expect(kinds("intro\na | b\n--- | ---\n1 | 2\n\nafter")).toEqual(["paragraph", "table", "paragraph"]);
  });

  it("does not make a table without a delimiter row that has every column", () => {
    expect(kinds("| a | b |\n| 1 | 2 |")).toEqual(["paragraph"]);
    expect(kinds("| a | b |\n|---|")).toEqual(["paragraph"]);
    expect(kinds("| a | b |\n|---|---|")).toEqual(["table"]);
  });

  it("reads hard line breaks: two spaces or a backslash before the line end", () => {
    expect(parseMarkdown("a  \nb\\\nc\nd")).toEqual([
      {
        kind: "paragraph",
        children: [
          { kind: "text", text: "a" },
          { kind: "break" },
          { kind: "text", text: "b" },
          { kind: "break" },
          { kind: "text", text: "c\nd" },
        ],
      },
    ]);
    // one trailing space is not a break, and is not kept either
    expect(parseMarkdown("a \nb")).toEqual([{ kind: "paragraph", children: [{ kind: "text", text: "a\nb" }] }]);
  });
});

/* ── inline text ───────────────────────────────────────────────────────────── */

describe("inline text", () => {
  it("reads code spans and leaves what is inside them alone", () => {
    expect(inline("a `*b* <i> &amp; \\` c")).toBe("a <code>*b* <i> &amp; \\</code> c");
    expect(inline("`` a ` b ``")).toBe("<code>a ` b</code>");
    expect(inline("`a\nb`")).toBe("<code>a b</code>");
  });

  it.each([
    ["*a*", "<em>a</em>"],
    ["_a_", "<em>a</em>"],
    ["**a**", "<strong>a</strong>"],
    ["__a__", "<strong>a</strong>"],
    ["***a***", "<em><strong>a</strong></em>"],
    ["~~a~~", "<del>a</del>"],
    ["*a **b** c*", "<em>a <strong>b</strong> c</em>"],
    ["**a *b* ~~c~~**", "<strong>a <em>b</em> <del>c</del></strong>"],
    ["*foo**bar**baz*", "<em>foo<strong>bar</strong>baz</em>"],
    ["*foo**bar*", "<em>foo**bar</em>"],
    ["**foo*bar**", "<strong>foo*bar</strong>"],
    ["foo*bar*", "foo<em>bar</em>"],
    ["5*6*78", "5<em>6</em>78"],
    ["*a `*` b*", "<em>a <code>*</code> b</em>"],
  ])("pairs emphasis marks: %s", (text, expected) => {
    expect(inline(text)).toBe(expected);
  });

  it.each([
    ["snake_case_name and a_b_c"],
    ["foo_bar_ baz"],
    ["a _foo_bar baz"],
    ["2 * 3 * 4"],
    ["** not strong **"],
    ["a ~single~ tilde and ~5 min"],
    ["*open"],
    ["closed*"],
    ["**a*"].slice(0, 0).concat("__a"),
  ])("leaves marks that do not pair as typed: %s", (text) => {
    expect(inline(text)).toBe(text);
  });

  it("reads a link with its title, and marks inside the link text", () => {
    expect(inline('[the *log*](https://ci.example/run "Run 42")')).toBe(
      link("https://ci.example/run", "the <em>log</em>", ' title="Run 42"'),
    );
    expect(inline("[`code`](./a.md)")).toBe(link("./a.md", "<code>code</code>"));
  });

  it("reads link targets with balanced parentheses, angle brackets and escapes", () => {
    expect(inline("[a](https://x.example/a_(b))")).toBe(link("https://x.example/a_(b)", "a"));
    expect(inline("[a](<./my file.md>)")).toBe(link("./my%20file.md", "a"));
    expect(inline("[a](./a\\)b)")).toBe(link("./a)b", "a"));
    expect(inline("[a](https://x.example/?a=1&amp;b=2)")).toBe(link("https://x.example/?a=1&b=2", "a"));
  });

  it("keeps square brackets inside link text, and still links after many that never close", () => {
    expect(inline("[a [b] c](./x)")).toBe(link("./x", "a [b] c"));
    expect(inline(`${"[".repeat(40)} [a](./x)`)).toBe(`${"[".repeat(40)} ${link("./x", "a")}`);
    expect(inline(`[a](./x) ${"[".repeat(40)}`)).toBe(`${link("./x", "a")} ${"[".repeat(40)}`);
    // it is the oldest brackets that stop waiting, so a link after any number of strays is still whole
    expect(inline(`${"[ ".repeat(20)}[x [y] z](./x)`)).toBe(`${"[ ".repeat(20)}${link("./x", "x [y] z")}`);
    // only so many brackets wait at once: past that the oldest gives up, and every character is still shown
    const nested = (depth: number) => `[outer ${"[".repeat(depth)}inner${"]".repeat(depth)}](./x)`;
    expect(inline(nested(10))).toBe(link("./x", `outer ${"[".repeat(10)}inner${"]".repeat(10)}`));
    expect(inline(nested(40))).toBe(nested(40));
  });

  it("shows the target when a link has no text", () => {
    expect(inline("[](https://x.example)")).toBe(link("https://x.example", "https://x.example"));
  });

  it("never puts a link inside a link: the inner one wins", () => {
    expect(inline("[a [b](./b) c](./a)")).toBe(`[a ${link("./b", "b")} c](./a)`);
    expect(inline("[see <https://b.example>](./a)")).toBe(
      `[see ${link("https://b.example", "https://b.example")}](./a)`,
    );
  });

  it("keeps an emphasis mark inside link text from pairing with one outside", () => {
    expect(inline("*[bar*](./u)")).toBe(`*${link("./u", "bar*")}`);
  });

  it("reads autolinks in angle brackets, addresses included", () => {
    expect(inline("<https://a.example/x?y=1>")).toBe(link("https://a.example/x?y=1", "https://a.example/x?y=1"));
    expect(inline("<mailto:a@b.example>")).toBe(link("mailto:a@b.example", "mailto:a@b.example"));
    expect(inline("<a@b.example>")).toBe(link("mailto:a@b.example", "a@b.example"));
  });

  it("links bare URLs and leaves the sentence's punctuation outside", () => {
    expect(inline("See https://a.example/p?q=1.")).toBe(
      `See ${link("https://a.example/p?q=1", "https://a.example/p?q=1")}.`,
    );
    expect(inline("(https://a.example/a_(b))")).toBe(`(${link("https://a.example/a_(b)", "https://a.example/a_(b)")})`);
    expect(inline("**http://a.example**")).toBe(`<strong>${link("http://a.example", "http://a.example")}</strong>`);
    expect(inline('"https://a.example", he said')).toBe(`"${link("https://a.example", "https://a.example")}", he said`);
  });

  it("keeps square brackets that belong to a bare URL, unless the URL stands in link text", () => {
    expect(inline("see https://a.example/list[0] now")).toBe(
      `see ${link("https://a.example/list[0]", "https://a.example/list[0]")} now`,
    );
    expect(inline("[see https://a.example/list](./x)")).toBe(link("./x", "see https://a.example/list"));
    expect(inline("[1] https://a.example/a]b")).toBe(`[1] ${link("https://a.example/a]b", "https://a.example/a]b")}`);
  });

  it("does not link a URL inside a word, a lone scheme, or a URL that is the text of a link", () => {
    expect(inline("xhttps://a.example")).toBe("xhttps://a.example");
    expect(inline("https:// and http://.")).toBe("https:// and http://.");
    expect(inline("[https://a.example](https://b.example)")).toBe(link("https://b.example", "https://a.example"));
    expect(inline("[*https://a.example*](https://b.example)")).toBe(
      link("https://b.example", "<em>https://a.example</em>"),
    );
  });

  it("reads an image, with marks in the alt text flattened to words", () => {
    expect(inline('![a *big* `diagram`](https://img.example/d.png "Fig 1")')).toBe(
      '<img src="https://img.example/d.png" alt="a big diagram" title="Fig 1" loading="lazy">',
    );
  });

  it("puts an image inside a link", () => {
    expect(inline("[![alt](https://img.example/d.png)](https://a.example)")).toBe(
      link("https://a.example", '<img src="https://img.example/d.png" alt="alt" loading="lazy">'),
    );
  });

  it("resolves backslash escapes of punctuation and keeps other backslashes", () => {
    expect(inline("\\*a\\* \\# \\[b\\](c) \\`d\\` \\\\ C:\\dir \\")).toBe("*a* # [b](c) `d` \\ C:\\dir \\");
  });

  it("resolves the common entities and numbered ones, and leaves unknown ones as typed", () => {
    expect(inline("&amp; &lt; &gt; &quot; &apos; &#65; &#x42; &copy; &amp")).toBe("& < > \" ' A B &copy; &amp");
    expect(textOf(md("a&nbsp;b"))).toBe(`a${String.fromCharCode(0xa0)}b`);
    // a number that is not a character becomes the replacement character instead of throwing
    expect(textOf(md("&#0; &#xD800; &#9999999;"))).toBe(Array(3).fill(String.fromCharCode(0xfffd)).join(" "));
  });

  it("does not let an entity or an escape start a mark", () => {
    expect(inline("&#42;a&#42; \\_b\\_")).toBe("*a* _b_");
  });
});

/* ── the view ──────────────────────────────────────────────────────────────── */

describe("markdown view", () => {
  it("is a prose block that takes a class", () => {
    const root = md("hi", { class: "max-w-prose" });
    expect(root.tag).toBe("div");
    expect(root.attrs["data-part"]).toBe("prose");
    expect(String(root.attrs.class).split(" ")).toEqual(["prose", "max-w-prose"]);
    expect(md("").children).toEqual([]);
  });

  it("draws headings as role=heading paragraphs from level 3, never as h1…h6", () => {
    expect(body("# a\n## b\n### c\n#### d\n###### f")).toBe(
      '<p role="heading" aria-level="3" data-heading="1">a</p>' +
        '<p role="heading" aria-level="4" data-heading="2">b</p>' +
        '<p role="heading" aria-level="5" data-heading="3">c</p>' +
        '<p role="heading" aria-level="6" data-heading="4">d</p>' +
        '<p role="heading" aria-level="6" data-heading="4">f</p>',
    );
  });

  it("starts headings at the level it is given", () => {
    expect(body("# a\n## b", { level: 1 })).toBe(
      '<p role="heading" aria-level="1" data-heading="1">a</p><p role="heading" aria-level="2" data-heading="2">b</p>',
    );
    expect(all(md("## b", { level: 4 }), "p")[0].attrs["aria-level"]).toBe(5);
    // a level that is not a usable number falls back instead of printing NaN
    for (const level of [Number.NaN, 0, -2, Number.POSITIVE_INFINITY]) {
      const value = all(md("# a", { level }), "p")[0].attrs["aria-level"];
      expect(Number.isInteger(value) && Number(value) >= 1, `level ${level} gives ${value}`).toBe(true);
    }
  });

  it("draws marks inside a heading and skips a heading with no text", () => {
    expect(body("## The `api` *now*")).toBe(
      '<p role="heading" aria-level="4" data-heading="2">The <code>api</code> <em>now</em></p>',
    );
    expect(body("#\n\ntext")).toBe("<p>text</p>");
  });

  it("draws fenced code through codeBlock: the text untouched, the language as a tag, a named focusable well", () => {
    const root = md('```ts\nconst a = "<b>";\n```');
    const [pre] = all(root, "pre");
    expect(textOf(pre)).toBe('const a = "<b>";');
    expect(pre.attrs).toMatchObject({ tabindex: 0, role: "group", "aria-label": "Code, ts" });
    const tag = all(root, "span").find((span) => span.attrs["data-part"] === "language");
    expect(tag && textOf(tag)).toBe("ts");
    expect(all(md("    plain"), "pre")[0].attrs["aria-label"]).toBe("Code");
  });

  it("draws a tight list with the words directly in the items and a loose one with paragraphs", () => {
    expect(body("- a\n- *b*")).toBe("<ul><li>a</li><li><em>b</em></li></ul>");
    expect(body("- a\n\n- b")).toBe("<ul><li><p>a</p></li><li><p>b</p></li></ul>");
    expect(body("- a\n  - b\n- c")).toBe("<ul><li>a<ul><li>b</li></ul></li><li>c</li></ul>");
  });

  it("gives the words of a tight item a paragraph when a block follows them, so the block keeps its spacing", () => {
    expect(body("- a\n  > b")).toBe("<ul><li><p>a</p><blockquote><p>b</p></blockquote></li></ul>");
  });

  it("writes the start number of an ordered list only when it is not 1", () => {
    expect(body("1. a\n2. b")).toBe("<ol><li>a</li><li>b</li></ol>");
    expect(body("7. a\n8. b")).toBe('<ol start="7"><li>a</li><li>b</li></ol>');
    expect(body("0. a")).toBe('<ol start="0"><li>a</li></ol>');
  });

  it("draws a task item as a disabled native checkbox, named and directly inside the item", () => {
    expect(body("- [ ] open\n- [x] done")).toBe(
      '<ul><li><input type="checkbox" disabled aria-label="Task">open</li>' +
        '<li><input type="checkbox" disabled checked aria-label="Task">done</li></ul>',
    );
    // loose: the first paragraph stays on the line of the box
    const [first] = all(md("- [x] a\n\n  b"), "li")[0].children.slice(1) as VNode[];
    expect(first.tag).toBe("p");
    expect(first.attrs.class).toBe("inline");
  });

  it("draws no empty paragraph where everything in it was refused", () => {
    // an image that may not load and has no alt text leaves nothing: no line, and no doubled gap between its neighbours
    const root = md("a\n\n![](./local.png)\n\nb");
    expect(root.children.map(show).join("")).toBe("<p>a</p><p>b</p>");
    expect(keys(root)).toEqual(["0:paragraph", "2:paragraph"]);
    expect(body("[](javascript:alert(1))")).toBe("");
    expect(body("> ![](./local.png)\n>\n> b")).toBe("<blockquote><p>b</p></blockquote>");
    expect(body("- a\n\n  ![](./local.png)\n\n- b")).toBe("<ul><li><p>a</p></li><li><p>b</p></li></ul>");
    // while text is arriving the cursor still has a line to stand on
    const CURSOR = '<span aria-hidden="true" data-part="cursor"></span>';
    expect(body("a\n\n![](./local.png)", { live: true })).toBe(`<p>a</p><p>${CURSOR}</p>`);
    expect(body("- a\n\n  ![](./local.png)", { live: true })).toBe(`<ul><li><p>a</p><p>${CURSOR}</p></li></ul>`);
  });

  it("draws quotes, rules and hard breaks with their own elements", () => {
    expect(body("> a\n> > b")).toBe("<blockquote><p>a</p><blockquote><p>b</p></blockquote></blockquote>");
    expect(body("a\n\n---\n\nb")).toBe("<p>a</p><hr><p>b</p>");
    expect(body("a  \nb")).toBe("<p>a<br>b</p>");
  });

  it("draws a table in a focusable scrolling group, with column headers and alignment", () => {
    const root = md("| L | C | R | N |\n|:--|:-:|--:|---|\n| 1 | 2 | 3 | 4 |");
    const wrap = root.children[0] as VNode;
    expect(wrap.attrs).toMatchObject({ role: "group", "aria-label": "Table", tabindex: 0 });
    expect(String(wrap.attrs.class).split(" ")).toContain("overflow-x-auto");
    expect(show(wrap.children[0])).toBe(
      '<table><thead><tr><th scope="col">L</th><th scope="col">C</th><th scope="col">R</th><th scope="col">N</th></tr></thead>' +
        "<tbody><tr><td>1</td><td>2</td><td>3</td><td>4</td></tr></tbody></table>",
    );
    const align = (tag: string) => all(root, tag).map((cell) => cell.attrs.class);
    expect(align("th")).toEqual(["text-left", "text-center", "text-right", undefined]);
    expect(align("td")).toEqual(["text-left", "text-center", "text-right", undefined]);
  });

  it("draws a table that has no rows yet without an empty body", () => {
    expect(all(md("| a |\n|---|"), "tbody")).toEqual([]);
  });

  it("opens links that leave the app in a new tab, and marks every link noreferrer", () => {
    const root = md(
      "[a](https://a.example) [b](HTTP://b.example) [c](./c) [d](#d) [e](mailto:e@e.example) [f](//f.example)",
    );
    expect(all(root, "a").map((a) => [a.attrs.href, a.attrs.target, a.attrs.rel])).toEqual([
      ["https://a.example", "_blank", "noreferrer"],
      ["HTTP://b.example", "_blank", "noreferrer"],
      ["./c", undefined, "noreferrer"],
      ["#d", undefined, "noreferrer"],
      ["mailto:e@e.example", undefined, "noreferrer"],
      ["//f.example", "_blank", "noreferrer"],
    ]);
  });
});

/* ── targets ───────────────────────────────────────────────────────────────── */

const CTRL = String.fromCharCode(1);
const ZWSP = String.fromCharCode(0x200b);
const LINE_SEPARATOR = String.fromCharCode(0x2028);

describe("link targets", () => {
  it.each([
    ["http://a.example/x"],
    ["https://a.example/x?y=1#z"],
    ["HTTPS://A.EXAMPLE"],
    ["mailto:a@b.example"],
    ["MailTo:a@b.example"],
    ["./a/b.md"],
    ["../a"],
    ["/root"],
    ["a/b:c"],
    ["#frag:ment"],
    ["?q=a:b"],
    ["file.md"],
  ])("allows %s", (url) => {
    expect(safeHref(url)).toBe(url);
    expect(all(md(`[t](${url})`), "a").map((a) => a.attrs.href)).toEqual([url]);
  });

  it.each([
    ["javascript:alert(1)"],
    ["JaVaScRiPt:alert(1)"],
    ["  javascript:alert(1)"],
    ["\tjavascript:alert(1)"],
    ["java\nscript:alert(1)"],
    ["java\tscript:alert(1)"],
    ["java\rscript:alert(1)"],
    [`${CTRL}javascript:alert(1)`],
    [`java${CTRL}script:alert(1)`],
    [`${ZWSP}javascript:alert(1)`],
    [`java${LINE_SEPARATOR}script:alert(1)`],
    ["javascript&colon;alert(1)"],
    ["javascript&#58;alert(1)"],
    ["javascript&#x3a;alert(1)"],
    ["javascript&#x3A;alert(1)"],
    ["&#106;avascript:alert(1)"],
    ["java&Tab;script:alert(1)"],
    ["java&NewLine;script:alert(1)"],
    ["java&#10;script:alert(1)"],
    ["javascript\\:alert(1)"],
    ["data:text/html,<script>alert(1)</script>"],
    ["data:text/html;base64,PHNjcmlwdD4="],
    ["vbscript:msgbox(1)"],
    ["VBScript:msgbox(1)"],
    ["file:///etc/passwd"],
    ["blob:https://a.example/1"],
    ["x-app://open"],
    ["foo:bar"],
  ])("never makes a link to %j, written plainly or in angle brackets", (url) => {
    for (const source of [`[label](${url})`, `[label](<${url}>)`, `[label](${url} "title")`, `a [label](${url}) b`]) {
      const root = md(source);
      expect(all(root, "a"), source).toEqual([]);
      walk(root, (node) => expect(Object.keys(node.attrs), source).not.toContain("href"));
      // the words are still there
      expect(textOf(root), source).toContain("label");
    }
  });

  it("refuses the same targets when asked directly, whatever surrounds them", () => {
    for (const url of [
      "javascript:alert(1)",
      " javascript:alert(1)",
      "\n\tJAVASCRIPT:alert(1)",
      "java\nscript:alert(1)",
      "java\tscript:alert(1)",
      `${CTRL}javascript:alert(1)`,
      `${ZWSP}javascript:alert(1)`,
      `${String.fromCharCode(0xfeff)}javascript:alert(1)`,
      "data:text/html,x",
      "vbscript:x",
      "",
      "   ",
    ])
      expect(safeHref(url), JSON.stringify(url)).toBeNull();
  });

  it("does not link an autolink or a bare URL with a refused scheme", () => {
    for (const source of [
      "<javascript:alert(1)>",
      "<data:text/html,x>",
      "<JAVASCRIPT:alert(1)>",
      "javascript:alert(1)",
    ]) {
      const root = md(source);
      expect(all(root, "a"), source).toEqual([]);
      expect(textOf(root)).toBe(source);
    }
  });

  it("refuses a web address with a control character in it, however it was written", () => {
    // a browser would drop the character and follow the rest: the reader would not be shown where the link goes
    for (const url of [
      `https://a.exa${CTRL}mple/x`,
      "https://a.exa\tmple/x",
      `/pa${LINE_SEPARATOR}th`,
      "mailto:a@b.example\nBcc:c@d.example",
    ])
      expect(safeHref(url), JSON.stringify(url)).toBeNull();
    for (const source of [
      `<https://a.exa${CTRL}mple/x>`,
      `see https://a.exa${CTRL}mple/x`,
      `[t](<https://a.exa${CTRL}mple/x>)`,
    ])
      expect(all(md(source), "a"), JSON.stringify(source)).toEqual([]);
  });

  it("shows a bare URL it refuses as the characters typed, all of them", () => {
    const text = `see https://a.exa${CTRL}mple/x?y=https://b.example/z end`;
    const root = md(text);
    expect(all(root, "a")).toEqual([]);
    expect(textOf(root)).toBe(text);
    // the next URL, after a space, is its own
    expect(all(md(`http://a${CTRL}b http://c.example`), "a").map((a) => a.attrs.href)).toEqual(["http://c.example"]);
  });

  it("keeps the text of a refused link, marks included", () => {
    expect(inline("[the *label*](javascript:alert(1)) after")).toBe("the <em>label</em> after");
  });
});

describe("an app's own link schemes", () => {
  const hrefs = (root: VNode) => all(root, "a").map((a) => a.attrs.href);

  it("are refused unless the app names them, then kept wherever a link may be written", () => {
    const text = "Open [run 42](tower://run/42), <tower://run/43> or [docs](https://example.com).";
    expect(hrefs(markdown({ text }))).toEqual(["https://example.com"]);
    expect(textOf(markdown({ text }))).toContain("run 42");
    expect(hrefs(markdown({ text, schemes: ["tower"] }))).toEqual([
      "tower://run/42",
      "tower://run/43",
      "https://example.com",
    ]);
    // any case, with or without the colon
    expect(hrefs(markdown({ text: "[a](TOWER:x)", schemes: ["Tower:"] }))).toEqual(["TOWER:x"]);
  });

  it("never let a script or a local file through, whatever the app lists", () => {
    const schemes = ["javascript", "vbscript", "data", "file", "blob", "filesystem", "about", "JavaScript:"];
    for (const url of ["javascript:alert(1)", "vbscript:x", "data:text/html,x", "file:///etc/passwd", "about:blank"]) {
      expect(safeHref(url, schemes), url).toBeNull();
      expect(hrefs(markdown({ text: `[x](${url})`, schemes })), url).toEqual([]);
    }
    // a name that is not a scheme is dropped, not matched loosely
    expect(safeHref("tower://x", ["tow er", "", "*"])).toBeNull();
  });

  it("do not open beside the app, and leave safeHref as it was for everyone else", () => {
    const [link] = all(markdown({ text: "[run](tower://run/42)", schemes: ["tower"] }), "a");
    expect(link.attrs.target).toBeUndefined();
    expect(safeHref("tower://run/42")).toBeNull();
    expect(safeHref("tower://run/42", ["tower"])).toBe("tower://run/42");
  });

  it("are part of what a growing text was read with: the same text with other schemes is read again", () => {
    const text = "See [run](tower://run/42) and more";
    expect(hrefs(markdown({ text: text.slice(0, 26), schemes: ["tower"] }))).toEqual(["tower://run/42"]);
    expect(hrefs(markdown({ text }))).toEqual([]);
    expect(hrefs(markdown({ text, schemes: ["tower"] }))).toEqual(["tower://run/42"]);
    const parse = markdownParser({ schemes: ["tower"] });
    expect(parse("[a](tower:x)")).toEqual(parseMarkdown("[a](tower:x)", { schemes: ["tower"] }));
    expect(JSON.stringify(parseMarkdown("[a](tower:x)"))).not.toContain("tower:x");
  });
});

describe("image sources", () => {
  it.each([
    ["https://img.example/a.png"],
    ["http://img.example/a.png"],
    ["HTTPS://img.example/a.png"],
    ["data:image/png;base64,iVBORw0KGgo="],
    ["data:image/jpeg;base64,AAAA"],
    ["data:image/gif;base64,AAAA"],
    ["data:image/webp;base64,AAAA"],
  ])("loads %s lazily", (url) => {
    expect(safeImageSrc(url)).toBe(url);
    const [img] = all(md(`![the alt](${url})`), "img");
    expect(img.attrs).toEqual({ src: url, alt: "the alt", loading: "lazy" });
    expect(img.children).toEqual([]);
  });

  it.each([
    ["javascript:alert(1)"],
    ["JaVaScRiPt:alert(1)"],
    ["data:image/svg+xml,%3Csvg%20onload=alert(1)%3E"],
    ["data:image/svg+xml;base64,PHN2Zz4="],
    ["data:text/html,x"],
    ["data:image/png"],
    ["vbscript:x"],
    ["file:///a.png"],
    ["./relative.png"],
    ["/absolute.png"],
    ["//img.example/a.png"],
    ["relative.png"],
    ["javascript&colon;alert(1)"],
  ])("shows the alt text instead of loading %j", (url) => {
    for (const source of [`![the alt](${url})`, `![the alt](<${url}>)`]) {
      const root = md(source);
      expect(all(root, "img"), source).toEqual([]);
      walk(root, (node) => expect(Object.keys(node.attrs), source).not.toContain("src"));
      expect(textOf(root), source).toBe("the alt");
    }
    expect(safeImageSrc(url)).toBeNull();
  });

  it("refuses a source with a control character or a space in it", () => {
    for (const url of [
      `https://img.example/a.png${CTRL}`,
      "https://img.example/\na.png",
      "data:image/png;base64,AA AA",
    ]) {
      expect(all(md(`![the alt](<${url}>)`), "img"), JSON.stringify(url)).toEqual([]);
    }
    expect(safeImageSrc(`https://img.example/a.png${CTRL}`)).toBeNull();
    expect(safeImageSrc("https://img.example/\na.png")).toBeNull();
    expect(safeImageSrc("data:image/png;base64,AA AA")).toBeNull();
    // a space in a web address is encoded rather than refused
    expect(safeImageSrc("https://img.example/my image.png")).toBe("https://img.example/my%20image.png");
  });
});

/* ── raw HTML ──────────────────────────────────────────────────────────────── */

describe("raw HTML", () => {
  const mountHtml = (text: string) => {
    const host = document.createElement("div");
    host.innerHTML = toHtml(md(text));
    return host;
  };
  afterEach(() => {
    document.body.innerHTML = "";
  });

  it.each([
    ["<script>alert(1)</script>"],
    ["<img src=x onerror=alert(1)>"],
    ['<a href="javascript:alert(1)">x</a>'],
    ["<iframe src=/x></iframe>"],
    ['<div onclick="alert(1)">\n\ntext\n\n</div>'],
    ["<style>*{display:none}</style>"],
    ["<!-- comment --><b>bold</b>"],
    ["<svg/onload=alert(1)>"],
    ["text <b>inline</b> text"],
    ["- <input type=text autofocus onfocus=alert(1)>"],
    ["> <details open ontoggle=alert(1)>"],
    ["| <b>a</b> |\n|---|\n| <script>x</script> |"],
  ])("shows %j as the characters typed", (source) => {
    const root = md(source);
    const typed = source.replace(/[\n|>-]|\s/g, "");
    // every character is still there, as text
    expect(textOf(root).replace(/[\n|>-]|\s/g, "")).toBe(typed);
    walk(root, (node) => {
      expect(["script", "iframe", "style", "svg", "b", "a", "img", "details", "button"]).not.toContain(node.tag);
      for (const name of Object.keys(node.attrs)) expect(name.startsWith("on"), name).toBe(false);
    });
    // and a browser that parses the serialised result finds no such element either
    const host = mountHtml(source);
    expect(
      host.querySelector("script, iframe, style, svg, b, a, img, details, [onclick], [onerror], [onload]"),
    ).toBeNull();
  });

  it("escapes text that looks like markup when serialised", () => {
    const host = mountHtml("a <script>alert(1)</script> b");
    expect(host.querySelector("p")!.textContent).toBe("a <script>alert(1)</script> b");
    expect(host.querySelector("p")!.children.length).toBe(0);
  });

  it("keeps HTML inside code as text as well", () => {
    const host = mountHtml("```html\n<script>alert(1)</script>\n```\n\n`<img onerror=x>`");
    expect(host.querySelector("script, img")).toBeNull();
    expect(host.querySelector("pre")!.textContent).toBe("<script>alert(1)</script>");
    expect(host.querySelector("p code")!.textContent).toBe("<img onerror=x>");
  });
});

/* ── every prefix ──────────────────────────────────────────────────────────── */

const DOC = [
  "# Release notes",
  "",
  'The **build** is *green*, ~~flaky~~ and `stable`. See [the log](https://ci.example/run/42 "Run 42"),',
  "<https://status.example> or https://bare.example/path_(a)?q=1.  ",
  "A hard break above and a backslash one here\\",
  "then an image: ![diagram](https://img.example/d.png)",
  "",
  "## Steps",
  "",
  "1. Install",
  "2. Configure",
  "   - nested *bullet*",
  "   - [x] done task",
  "   - [ ] open task",
  "3. Run:",
  "",
  "   ```bash",
  "   npm test -- --run",
  "   ```",
  "",
  "> Quoted **text**",
  "> > nested quote",
  "lazy line",
  "",
  "| Name | Value | Note |",
  "|:-----|------:|:----:|",
  "| a    | 1     | `x`  |",
  "| b \\| c | 2 |",
  "",
  "---",
  "",
  "    indented code",
  "",
  "#### Hostile",
  "",
  "<script>alert(1)</script> <img src=x onerror=alert(1)> <a href='javascript:x' onclick=x>",
  "[bad](javascript:alert(1)) [bad](JaVaScRiPt&colon;alert(1)) ![bad](javascript:alert(1)) &amp; &lt;b&#62;",
  "[ok](./relative.md) <a@b.example> ![data](data:image/png;base64,AAAA) ![svg](data:image/svg+xml,x)",
  "",
  "~~~html",
  "an open fence with <b>html</b>, *stars* and a [link](javascript:x)",
].join("\n");

const ALLOWED_TAGS = new Set([
  ...["div", "p", "span", "a", "em", "strong", "del", "code", "pre", "br", "img", "hr", "input"],
  ...["ul", "ol", "li", "blockquote", "table", "thead", "tbody", "tr", "th", "td"],
]);
const ALLOWED_ATTRS = new Set([
  ...["class", "role", "tabindex", "title", "href", "rel", "target", "src", "alt", "loading", "start", "scope"],
  ...["type", "disabled", "checked", "aria-label", "aria-level", "aria-hidden"],
  ...["data-part", "data-heading", "data-copy-source"],
]);
// written independently of safeHref: what the brief allows, as a browser would read the scheme
const isSafeHref = (href: string) => /^(?:https?:|mailto:)/i.test(href) || !/^[^/?#]*:/.test(href);
const isSafeSrc = (src: string) => /^(?:https?:|data:image\/(?:png|jpeg|gif|webp)[;,])/i.test(src);

function audit(root: VNode, context: string) {
  walk(root, (node) => {
    expect(ALLOWED_TAGS.has(node.tag), `<${node.tag}> in ${context}`).toBe(true);
    for (const [name, value] of Object.entries(node.attrs)) {
      expect(name.startsWith("on"), `${name} in ${context}`).toBe(false);
      expect(ALLOWED_ATTRS.has(name), `${name} in ${context}`).toBe(true);
      expect(String(value), `${name} in ${context}`).not.toMatch(/NaN|undefined/);
    }
    if (node.tag === "a") {
      expect(isSafeHref(String(node.attrs.href)), `href ${node.attrs.href} in ${context}`).toBe(true);
      expect(node.attrs.rel).toBe("noreferrer");
    }
    if (node.tag === "img") expect(isSafeSrc(String(node.attrs.src)), `src ${node.attrs.src} in ${context}`).toBe(true);
    if (node.tag === "input") expect(node.attrs).toMatchObject({ type: "checkbox", disabled: "" });
  });
}

describe("text that stops anywhere", () => {
  it("has every kind of block and mark in the sample", () => {
    const root = md(DOC);
    for (const tag of ALLOWED_TAGS) expect(all(root, tag).length, `<${tag}> in the sample`).toBeGreaterThan(0);
    expect(all(root, "a").map((a) => a.attrs.href)).toEqual([
      "https://ci.example/run/42",
      "https://status.example",
      "https://bare.example/path_(a)?q=1",
      "./relative.md",
      "mailto:a@b.example",
    ]);
    expect(all(root, "img").map((img) => img.attrs.src)).toEqual([
      "https://img.example/d.png",
      "data:image/png;base64,AAAA",
    ]);
  });

  it("draws every prefix of a long mixed document, from allowed elements only, with one cursor at the end", () => {
    for (let n = 0; n <= DOC.length; n++) {
      const text = DOC.slice(0, n);
      const context = `prefix ${n} ${JSON.stringify(text.slice(-24))}`;
      let root!: VNode;
      expect(() => (root = md(text, { live: true })), context).not.toThrow();
      audit(root, context);
      expect(cursors(root).length, `cursors in ${context}`).toBe(1);
      const settled = md(text);
      expect(cursors(settled).length, `cursors when settled, ${context}`).toBe(0);
      // the cursor is the only thing streaming adds
      expect(textOf(root), context).toBe(textOf(settled));
    }
  });

  it("loses none of the reader's words at any prefix: plain words survive whatever surrounds them", () => {
    const words = (s: string) => s.match(/[A-Za-z]{4,}/g) ?? [];
    for (let n = 0; n <= DOC.length; n += 7) {
      const text = DOC.slice(0, n);
      const drawn = textOf(md(text));
      // targets and titles live in attributes (or are dropped with a refused link), everything else is text
      const hidden =
        /https|example|path|javascript|alert|JaVaScRiPt|colon|relative|data|image|base|AAAA|bash|html|diagram/;
      for (const word of words(text)) if (!hidden.test(word)) expect(drawn, `"${word}" at prefix ${n}`).toContain(word);
    }
  });

  it("draws every prefix of text made only of marks", () => {
    const marks = "*_~`[]()<>!#-+|\\&;:>\n \t\"'=1.x";
    // a fixed pseudo-random walk over the marks: the same text on every run
    let seed = 7;
    let text = "";
    for (let i = 0; i < 1500; i++) {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      text += marks[seed % marks.length];
    }
    for (let n = 0; n <= text.length; n++) {
      const context = `mark soup prefix ${n}`;
      let root!: VNode;
      expect(() => (root = md(text.slice(0, n), { live: true })), context).not.toThrow();
      audit(root, context);
    }
  });

  it("draws text cut in the middle of a surrogate pair", () => {
    const emoji = String.fromCodePoint(0x1f600);
    for (const text of [`*${emoji}*`, `[${emoji}](./a)`, `\`${emoji}\``, `# ${emoji}`])
      for (let n = 0; n <= text.length; n++) expect(() => md(text.slice(0, n), { live: true })).not.toThrow();
  });
});

/* ── streaming ─────────────────────────────────────────────────────────────── */

describe("streaming", () => {
  it("treats an unterminated fence as an open code block to the end of the text", () => {
    expect(parseMarkdown("before\n\n```js\nconst a = 1;\n\n# not a heading\n- not a list")).toEqual([
      { kind: "paragraph", children: [{ kind: "text", text: "before" }] },
      { kind: "code", code: "const a = 1;\n\n# not a heading\n- not a list", language: "js", open: true },
    ]);
    expect(parseMarkdown("```")).toEqual([{ kind: "code", code: "", open: true }]);
  });

  it("closes the block when the fence arrives, without changing which block it is", () => {
    const open = md("```js\na", { live: true });
    const closed = md("```js\na\n```", { live: true });
    expect(parseMarkdown("```js\na\n```")).toEqual([{ kind: "code", code: "a", language: "js" }]);
    expect(keys(open)).toEqual(["0:code"]);
    expect(keys(closed)).toEqual(["0:code"]);
  });

  it.each([
    ["**bold that never clo"],
    ["*em and _nested"],
    ["~~struck"],
    ["`code that never clo"],
    ["[text](https://a.exam"],
    ["[text](<https://a.example"],
    ['[text](https://a.example "tit'],
    ["[text]("],
    ["[text"],
    ["![alt](https://img.example/a.pn"],
    ["&am"],
    ["a \\"],
  ])("shows %j as the characters typed until its closing mark arrives", (text) => {
    expect(inline(text)).toBe(text);
  });

  it("links a bare URL as soon as it is one, even inside an autolink that has not closed", () => {
    expect(inline("<https://a.exam")).toBe(`<${link("https://a.exam", "https://a.exam")}`);
    expect(inline("<https://a.example>")).toBe(link("https://a.example", "https://a.example"));
  });

  it("makes the link, the emphasis and the image once they are whole", () => {
    expect(inline("[text](https://a.example)")).toBe(link("https://a.example", "text"));
    expect(inline("**bold that closes**")).toBe("<strong>bold that closes</strong>");
    expect(inline("![alt](https://img.example/a.png)")).toBe(
      '<img src="https://img.example/a.png" alt="alt" loading="lazy">',
    );
  });

  it("keeps a table a paragraph until its delimiter row has a mark for every column", () => {
    const head = "| a | b | c |";
    expect(kinds(head)).toEqual(["paragraph"]);
    for (const partial of ["|", "|-", "|---|", "|---|--", "|---|---|", "|---|---|:"])
      expect(kinds(`${head}\n${partial}`), partial).toEqual(["paragraph"]);
    for (const whole of ["|---|---|-", "|---|---|---|", "|:--|:-:|--:|"])
      expect(kinds(`${head}\n${whole}`), whole).toEqual(["table"]);
  });

  it("does not flash an empty bullet for a star that ends the text: it is usually emphasis arriving", () => {
    expect(kinds("text\n\n*")).toEqual(["paragraph", "paragraph"]);
    expect(kinds("*")).toEqual(["paragraph"]);
    // a space or a line end after it settles the matter, and inside a list of stars it is the next item
    expect(kinds("* ")).toEqual(["list"]);
    expect(kinds("*\n")).toEqual(["list"]);
    expect(kinds("-")).toEqual(["list"]);
    const [list] = parseMarkdown("* a\n*");
    expect(list.kind === "list" && list.items.length).toBe(2);
  });

  it("draws no cursor unless streaming", () => {
    expect(cursors(md("text")).length).toBe(0);
    expect(cursors(md("text", { live: false })).length).toBe(0);
    expect(cursors(md("")).length).toBe(0);
  });

  it("waits with the cursor in an empty first paragraph before any text has arrived", () => {
    const root = md("", { live: true });
    expect(body("", { live: true })).toBe('<p><span aria-hidden="true" data-part="cursor"></span></p>');
    // the same key the first paragraph will have, so the element stays
    expect(keys(root)).toEqual(keys(md("Hello", { live: true })));
  });

  const CURSOR = '<span aria-hidden="true" data-part="cursor"></span>';
  it.each([
    ["a paragraph", "one\n\ntwo", `<p>one</p><p>two${CURSOR}</p>`],
    ["a heading", "# Title", `<p role="heading" aria-level="3" data-heading="1">Title${CURSOR}</p>`],
    ["a heading with no text yet", "text\n\n## ", `<p>text</p><p>${CURSOR}</p>`],
    ["the last item of a list", "- a\n- b", `<ul><li>a</li><li>b${CURSOR}</li></ul>`],
    ["an item with no text yet", "- a\n-", `<ul><li>a</li><li>${CURSOR}</li></ul>`],
    ["a nested list", "- a\n  - b", `<ul><li>a<ul><li>b${CURSOR}</li></ul></li></ul>`],
    ["a loose list", "- a\n\n- b", `<ul><li><p>a</p></li><li><p>b${CURSOR}</p></li></ul>`],
    ["a task", "- [x] a", `<ul><li><input type="checkbox" disabled checked aria-label="Task">a${CURSOR}</li></ul>`],
    ["a quote", "> a\n> > b", `<blockquote><p>a</p><blockquote><p>b${CURSOR}</p></blockquote></blockquote>`],
    ["an empty quote", ">", `<blockquote>${CURSOR}</blockquote>`],
    ["a rule", "a\n\n---", `<p>a</p><hr><p>${CURSOR}</p>`],
    ["inside a link that just closed", "[a](./a)", `<p>${link("./a", "a")}${CURSOR}</p>`],
  ])("puts the cursor at the end of %s", (_, text, expected) => {
    expect(body(text, { live: true })).toBe(expected);
  });

  it("puts the cursor inside the code of an open fence, after the text", () => {
    const root = md("```js\nconst a = 1;", { live: true });
    const [code] = all(root, "code");
    expect(code.children.map(show).join("")).toBe(`const a = 1;${CURSOR}`);
    // and leaves the text a copy button would take untouched
    expect(textOf(all(root, "pre")[0])).toBe("const a = 1;");
    expect(cursors(md("```js\nconst a = 1;")).length).toBe(0);
  });

  it("puts the cursor in the last cell of a table, or the last header before any row", () => {
    const rows = md("| a | b |\n|---|---|\n| 1 | 2 |\n| 3 |", { live: true });
    expect(all(rows, "td").map((cell) => cell.children.map(show).join(""))).toEqual(["1", "2", "3", CURSOR]);
    const head = md("| a | b |\n|---|---|", { live: true });
    expect(all(head, "th").map((cell) => cell.children.map(show).join(""))).toEqual(["a", `b${CURSOR}`]);
  });
});

/* ── keys ──────────────────────────────────────────────────────────────────── */

describe("keys", () => {
  it("keys blocks by index and kind", () => {
    expect(keys(md("# T\n\ntext\n\n- a\n\n> q\n\n```\nc\n```\n\n---\n\n| a |\n|---|"))).toEqual([
      "0:heading",
      "1:paragraph",
      "2:list",
      "3:quote",
      "4:code",
      "5:rule",
      "6:table",
    ]);
  });

  it("keeps the keys of earlier blocks when a message grows by a block", () => {
    const parts = DOC.split("\n\n");
    let before: (string | undefined)[] = [];
    for (let n = 1; n <= parts.length; n++) {
      const now = keys(md(parts.slice(0, n).join("\n\n"), { live: true }));
      // only the block that was last may have changed
      expect(now.slice(0, Math.max(0, before.length - 1)), `after part ${n}`).toEqual(before.slice(0, -1));
      expect(now.length).toBeGreaterThanOrEqual(before.length);
      before = now;
    }
    expect(new Set(before).size, "keys are unique among siblings").toBe(before.length);
  });

  it("keeps the keys of every block but the last one at each character that arrives", () => {
    let before: (string | undefined)[] = [];
    for (let n = 0; n <= DOC.length; n++) {
      const now = keys(md(DOC.slice(0, n), { live: true }));
      expect(now.slice(0, Math.max(0, before.length - 1)), `at ${n} ${JSON.stringify(DOC.slice(n - 12, n))}`).toEqual(
        before.slice(0, -1),
      );
      before = now;
    }
  });

  it("gives a block that changes kind a new key, so it is replaced rather than patched", () => {
    expect(keys(md("| a | b |\n|---|"))).toEqual(["0:paragraph"]);
    expect(keys(md("| a | b |\n|---|---|"))).toEqual(["0:table"]);
  });

  it("keys list items by position and a task's box by its state", () => {
    const items = all(md("- [ ] a\n- [x] b"), "li");
    expect(items.map((item) => item.key)).toEqual(["0", "1"]);
    expect(items.map((item) => (item.children[0] as VNode).key)).toEqual(["unchecked", "checked"]);
  });
});

/* ── hostile sizes ─────────────────────────────────────────────────────────── */

describe("limits", () => {
  const depthOf = (root: VNode, tags: string[]) => {
    let deepest = 0;
    const visit = (node: VChild, depth: number) => {
      if (typeof node === "string") return;
      const next = tags.includes(node.tag) ? depth + 1 : depth;
      deepest = Math.max(deepest, next);
      node.children.forEach((child) => visit(child, next));
    };
    visit(root, 0);
    return deepest;
  };
  const SIZE = 200 * 1024;
  const fill = (unit: string) => unit.repeat(Math.ceil(SIZE / unit.length)).slice(0, SIZE);
  /** Generous: an ordinary 200 KB message takes about a tenth of a second; a quadratic slip takes many seconds. */
  const BOUND_MS = 2000;
  const timed = (text: string) => {
    const start = performance.now();
    const root = md(text, { live: true });
    return { root, ms: performance.now() - start };
  };

  it("stops nesting quotes and lists at depth 8 and shows the rest as text", () => {
    const quotes = md(`${"> ".repeat(50)}deep`);
    expect(depthOf(quotes, ["blockquote"])).toBe(8);
    expect(textOf(quotes)).toBe(`${"> ".repeat(42)}deep`);
    const lists = md(`${"- ".repeat(50)}deep`);
    expect(depthOf(lists, ["ul"])).toBe(8);
    expect(textOf(lists)).toBe(`${"- ".repeat(42)}deep`);
    const mixed = md(`${"> - ".repeat(20)}deep`);
    expect(depthOf(mixed, ["blockquote", "ul"])).toBe(8);
  });

  it("flattens emphasis nested absurdly deep instead of building a deep tree", () => {
    const root = md(`${"*_".repeat(200)}deep${"_*".repeat(200)}`);
    expect(depthOf(root, ["em", "strong"])).toBeLessThanOrEqual(17);
    expect(textOf(root)).toContain("deep");
    // one long run on each side pairs up two marks at a time: fifty deep if nothing stopped it
    const run = md(`${"*".repeat(100)}deep${"*".repeat(100)}`);
    expect(depthOf(run, ["em", "strong"])).toBe(16);
    expect(textOf(run)).toContain("deep");
  });

  it("parses and draws 200 KB of ordinary text well within a second", () => {
    const { root, ms } = timed(fill(`${DOC}\n~~~\n\n`));
    expect(root.children.length).toBeGreaterThan(1000);
    expect(ms).toBeLessThan(BOUND_MS);
  });

  it.each([
    ["emphasis openers", "*a "],
    ["emphasis that opens and closes", "**a"],
    ["one run of stars", "*"],
    ["mixed marks", "*a_b~~c"],
    ["underscores", "_a_ "],
    ["open brackets", "["],
    ["link starts", "[a]("],
    ["link titles", '[a](b "'],
    ["image starts", "![a](b"],
    ["backticks", "`a "],
    ["angle brackets", "<a"],
    ["ampersands", "&#1"],
    ["backslashes", "\\"],
    ["bare URL starts", "http://"],
    ["quote marks on one line", "> "],
    ["quote lines", "> > > > > > > > > > > > x\n"],
    ["list lines", "- a\n"],
    ["list marks on one line", "- "],
    ["heading lines", "# a\n"],
    ["fences", "```\n"],
    ["table rows", "| 1 | 2 |\n"],
    ["pipes", "a | b\n"],
    ["soft breaks", "a\n"],
    ["hard breaks", "a   \n"],
    ["blank lines", "\n"],
  ])("stays linear on 200 KB of %s", (_, unit) => {
    expect(timed(fill(unit)).ms).toBeLessThan(BOUND_MS);
  });

  it.each([
    ["stars around one word", `${"*".repeat(SIZE / 2)}a${"*".repeat(SIZE / 2)}`],
    ["brackets that all close", `${"[".repeat(SIZE / 2)}${"]".repeat(SIZE / 2)}`],
    ["spaces inside one line", `a${" ".repeat(SIZE)}b\nc`],
    ["backtick runs of every length", Array.from({ length: 600 }, (_, i) => `${"`".repeat(i + 1)}a`).join(" ")],
    ["a refused link around everything", `[${fill("*a* ")}](javascript:x)`],
    ["a link around many URLs", `[${fill("https://a.example ")}](https://b.example)`],
    ["an address that never ends", `<a@${"b.".repeat(SIZE / 2)}`],
    ["a title that never ends", `[a](b "${'\\"'.repeat(SIZE / 2)}`],
    ["closing marks that match no opener", `${"*a ".repeat(SIZE / 4)}${"a_ ".repeat(SIZE / 4)}`],
    ["URLs inside brackets with nothing between them", `${"[".repeat(SIZE / 4)}${"http://x]".repeat(SIZE / 4)}`],
    ["URLs with a control character and nothing between them", fill(`http://a${CTRL}`)],
    ["refused links nested around marked text", `${"[*a* ".repeat(SIZE / 20)}${"](javascript:x)".repeat(SIZE / 20)}`],
    ["links to nowhere nested around marked text", `${"[*a* ".repeat(SIZE / 8)}${"]()".repeat(SIZE / 8)}`],
    ["brackets held open around marked text", `${"[".repeat(64)}${fill("*a* ")}${"](javascript:x)".repeat(64)}`],
  ])("stays linear on %s", (_, text) => {
    expect(timed(text).ms).toBeLessThan(BOUND_MS);
  });

  it("does not let a wide table header multiply the input", () => {
    const columns = 20_000;
    const text = `${"|a".repeat(columns)}\n${"|-".repeat(columns)}\n${"|x\n".repeat(30_000)}`;
    const { root, ms } = timed(text);
    let nodes = 0;
    walk(root, () => nodes++);
    // 600 million cells if every short row were padded to the header's width
    expect(nodes).toBeLessThan(200_000);
    expect(ms).toBeLessThan(BOUND_MS);
    // nothing is lost: the rows past the limit are still shown, as text
    expect(textOf(root).split("x").length - 1).toBe(30_000);
  });

  it("still pads the short rows of an ordinary table", () => {
    const [table] = parseMarkdown(`| a | b | c |\n|---|---|---|\n${"| 1 |\n".repeat(500)}`);
    expect(table.kind === "table" && table.rows.length).toBe(500);
    expect(table.kind === "table" && table.rows.every((row) => row.length === 3)).toBe(true);
  });
});

/* ── the shells ────────────────────────────────────────────────────────────── */

describe.each(["react", "svelte"] as const)("%s Markdown", (shell) => {
  const cleanups: (() => void)[] = [];
  afterEach(() => {
    cleanups.splice(0).forEach((fn) => fn());
    document.body.innerHTML = "";
    vi.restoreAllMocks();
  });
  /** Mount the shell; `set` changes its props as a parent would. */
  function setup(initial: MarkdownProps) {
    const el = document.body.appendChild(document.createElement("div"));
    if (shell === "react") {
      const { class: className, ...rest } = initial;
      let props = { ...rest, className };
      let root!: Root;
      act(() => {
        root = createRoot(el);
        root.render(createElement(Markdown, props));
      });
      cleanups.push(() => act(() => root.unmount()));
      return {
        el,
        set: (next: Partial<MarkdownProps>) => {
          props = { ...props, ...next };
          act(() => root.render(createElement(Markdown, props)));
        },
      };
    }
    const props = reactive({ ...initial });
    const instance = mount(SvelteMarkdown, { target: el, props });
    flushSync();
    cleanups.push(() => unmount(instance));
    return {
      el,
      set: (next: Partial<MarkdownProps>) => {
        Object.assign(props, next);
        flushSync();
      },
    };
  }

  it("renders what the core describes, void elements included", () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    const { el } = setup({ text: DOC, class: "max-w-prose" });
    const root = el.firstElementChild!;
    expect(root.className).toBe("prose max-w-prose");
    const described = md(DOC);
    for (const tag of ALLOWED_TAGS)
      expect(root.querySelectorAll(tag).length + (root.matches(tag) ? 1 : 0), tag).toBe(all(described, tag).length);
    expect(root.textContent).toBe(textOf(described));
    expect([...root.querySelectorAll("a")].map((a) => a.getAttribute("href"))).toEqual(
      all(described, "a").map((a) => a.attrs.href),
    );
    expect(root.querySelector("img")!.getAttribute("loading")).toBe("lazy");
    expect(root.querySelector("[role=heading]")!.getAttribute("aria-level")).toBe("3");
    expect(root.querySelector("script")).toBeNull();
    expect(errors).not.toHaveBeenCalled();
  });

  it("shows task boxes checked or not, disabled, and follows the text when it changes", () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    const { el, set } = setup({ text: "- [ ] a\n- [x] b" });
    const boxes = () => [...el.querySelectorAll<HTMLInputElement>("input[type=checkbox]")];
    expect(boxes().map((box) => [box.checked, box.disabled])).toEqual([
      [false, true],
      [true, true],
    ]);
    set({ text: "- [x] a\n- [ ] b" });
    expect(boxes().map((box) => box.checked)).toEqual([true, false]);
    expect(errors).not.toHaveBeenCalled();
  });

  it("keeps the elements of earlier blocks while the text grows, and moves the cursor", () => {
    const { el, set } = setup({ text: "First paragraph.", live: true });
    const first = el.querySelector("p")!;
    expect(first.querySelector("[data-part=cursor]")).not.toBeNull();
    set({ text: "First paragraph.\n\n- item" });
    set({ text: "First paragraph.\n\n- item\n- another\n\n```js\nlet a" });
    expect(el.querySelector("p")).toBe(first);
    expect(first.querySelector("[data-part=cursor]")).toBeNull();
    expect(el.querySelectorAll("[data-part=cursor]").length).toBe(1);
    expect(el.querySelector("pre [data-part=cursor]")).not.toBeNull();
    set({ live: false });
    expect(el.querySelector("[data-part=cursor]")).toBeNull();
    expect(el.querySelector("p")).toBe(first);
    expect(el.querySelector("pre")!.textContent).toBe("let a");
  });

  it("starts headings at the level it is given", () => {
    const { el, set } = setup({ text: "## Title", level: 2 });
    expect(el.querySelector("[role=heading]")!.getAttribute("aria-level")).toBe("3");
    set({ level: 4 });
    expect(el.querySelector("[role=heading]")!.getAttribute("aria-level")).toBe("5");
    expect(el.querySelector("h1, h2, h3, h4, h5, h6")).toBeNull();
  });
});

/* ── a text that grows ─────────────────────────────────────────────────────── */

describe("markdownParser: reading only the end of a text that grew", () => {
  /** A small generator with a seed, so a failure can be repeated. */
  const rng = (seed: number) => () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  // lines chosen to start, continue, interrupt and end every kind of block, with the half-typed forms in between
  const LINES = [
    "",
    "",
    "plain words",
    "more *words* and `code`",
    "    indented four",
    "  indented two",
    "# Heading",
    "#",
    "#hashtag",
    "- item",
    "-",
    "- [x] task",
    "  continued under an item",
    "1. first",
    "2. second",
    "> quoted",
    ">",
    "lazy line",
    "```ts",
    "```",
    "~~~",
    "---",
    "***",
    "*",
    "| a | b |",
    "|---|---|",
    "| 1 | 2 |",
    "a | b",
    "-- | --",
    "[link](https://example.com)",
    "![](./local.png)",
    "text with a trailing break  ",
    "\tTabbed",
  ];
  const BREAKS = ["\n", "\n", "\n", "\r\n", "\r"];
  const sample = (random: () => number, lines: number) => {
    let text = "";
    for (let i = 0; i < lines; i++)
      text += LINES[Math.floor(random() * LINES.length)] + BREAKS[Math.floor(random() * BREAKS.length)];
    return text;
  };

  it("gives the same tree as a parse from the start, whatever the pieces it arrives in", () => {
    for (let seed = 1; seed <= 400; seed++) {
      const random = rng(seed);
      const text = sample(random, 4 + Math.floor(random() * 40));
      const parse = markdownParser();
      let at = 0;
      while (at < text.length) {
        // mostly a few characters at a time, sometimes a line or more, so every cut point comes up
        at = Math.min(text.length, at + 1 + Math.floor(random() * (random() < 0.8 ? 6 : 60)));
        const prefix = text.slice(0, at);
        expect(parse(prefix), `seed ${seed}, ${at} characters: ${JSON.stringify(prefix)}`).toEqual(
          parseMarkdown(prefix),
        );
      }
    }
  });

  it("character by character, including a byte order mark and a line break that arrives in two halves", () => {
    const text =
      "\ufeff# Title\r\n\r\nA paragraph\rthat goes on\r\n\r\n- one\r\n- two\r\n\r\n| a | b |\r\n|---|---|\r\n| 1 | 2 |\r\n\r\nEnd\0.";
    const parse = markdownParser();
    for (let n = 0; n <= text.length; n++)
      expect(parse(text.slice(0, n)), `${n}`).toEqual(parseMarkdown(text.slice(0, n)));
  });

  it("the lines just before the one that is arriving are read again: every pair of cuts of awkward texts", () => {
    // a row of dashes two lines back turns the line above it into a table head; a lazy line continues a quote
    const texts = [
      "> quote\n#hashtag\n- a\n\n  b\n\n\n|---|---|\ntext\n|\r| :-: | -:",
      "one\n\ntwo\na | b\n-- | --\n1 | 2\n\nthree",
      "- a\n\n  b\n\n  c\n- d\n\ne",
      "> a\nlazy\n> b\n\n```\ncode\n\n\n```\nend",
      "text\n\n    code\n\n    more\n\ntext\n---\n\n***",
    ];
    for (const text of texts)
      for (let first = 1; first < text.length; first++) {
        const parse = markdownParser();
        parse(text.slice(0, first));
        for (let at = first + 1; at <= text.length; at++) {
          // from the same first cut, one step to every later one, then on from there
          const fresh = markdownParser();
          fresh(text.slice(0, first));
          expect(fresh(text.slice(0, at)), `${JSON.stringify(text)} cut at ${first}, then ${at}`).toEqual(
            parseMarkdown(text.slice(0, at)),
          );
        }
        for (let at = first + 1; at <= text.length; at++)
          expect(parse(text.slice(0, at)), `${JSON.stringify(text)} from ${first}, one by one to ${at}`).toEqual(
            parseMarkdown(text.slice(0, at)),
          );
      }
  });

  it("hands back the very same blocks once they can no longer change", () => {
    const parse = markdownParser();
    const head = "# Plan\n\nFirst paragraph.\n\n- one\n- two\n\n";
    const before = parse(head + "Second paragraph\n\nThird\n\nFourth\n\nFifth");
    const after = parse(head + "Second paragraph\n\nThird\n\nFourth\n\nFifth, and more of it");
    expect(after).not.toBe(before);
    expect(after.slice(0, 3).map((block, i) => block === before[i])).toEqual([true, true, true]);
    expect(after[after.length - 1]).not.toBe(before[before.length - 1]);
    // the same text again is the same answer; a text that is not a continuation is read from the start
    expect(parse(head + "Second paragraph\n\nThird\n\nFourth\n\nFifth, and more of it")).toBe(after);
    const other = parse("# Plan\n\nSomething else");
    expect(other[0]).not.toBe(before[0]);
    expect(other).toEqual(parseMarkdown("# Plan\n\nSomething else"));
    // nor is a longer text that only begins the same way (the message was replaced, not continued)
    const replaced = "# Plan\n\nSomething else entirely.\n\nIt has more to say than\n\nwhat was here\n\nbefore it.";
    expect(
      parse("# Plan\n\nSomething else, at first\n\nwith a second paragraph\n\nand a third\n\nand a fourth"),
    ).toEqual(
      parseMarkdown("# Plan\n\nSomething else, at first\n\nwith a second paragraph\n\nand a third\n\nand a fourth"),
    );
    expect(parse(replaced)).toEqual(parseMarkdown(replaced));
    expect(parse("")).toEqual([]);
  });

  it("a table's padding budget carries over the place it reads on from", () => {
    // 10,000 padded cells are allowed in one text: the limit has to be reached at the same row either way
    const wide = "|" + " h |".repeat(60) + "\n|" + "---|".repeat(60) + "\n" + "| x |\n".repeat(120);
    const text = wide + "\nbetween\n\n" + wide + "\nafter\n\n" + wide + "\nend";
    const parse = markdownParser();
    for (let at = 0; at < text.length; at += 997) parse(text.slice(0, at));
    expect(parse(text)).toEqual(parseMarkdown(text));
  });
});

describe("markdownParser: limits that are counted across the whole text", () => {
  it("the padding budget is the same after reading on many times, wherever the limit falls", () => {
    // twenty small tables of short rows under a wide head: the 10,000 padded cells run out in the middle of one
    const table = "|" + " h |".repeat(60) + "\n|" + "---|".repeat(60) + "\n" + "| x |\n".repeat(20);
    const text = Array.from({ length: 20 }, (_, k) => `${table}\nbetween ${k}\n\n`).join("");
    const parse = markdownParser();
    const lines = text.split("\n");
    let sofar = "";
    for (const line of lines) {
      sofar += line + "\n";
      parse(sofar);
    }
    expect(parse(sofar)).toEqual(parseMarkdown(sofar));
  });
});

describe("markdown(): a message that is arriving", () => {
  it("draws settled blocks as the very same VNodes, and the last block anew", () => {
    const head = "# Report\n\nIntro paragraph.\n\n```ts\nconst a = 1;\n```\n\n";
    const first = markdown({ text: head + "One\n\nTwo\n\nThree\n\nFour", live: true });
    const second = markdown({ text: head + "One\n\nTwo\n\nThree\n\nFour and", live: true });
    expect(second.children.slice(0, 3).map((child, i) => child === first.children[i])).toEqual([true, true, true]);
    expect(second.children[second.children.length - 1]).not.toBe(first.children[first.children.length - 1]);
    expect(toHtml(second)).toBe(toHtml(md(head + "One\n\nTwo\n\nThree\n\nFour and", { live: true })));
    // a different heading level is a different drawing of the same blocks
    const deeper = markdown({ text: head + "One\n\nTwo\n\nThree\n\nFour and", live: true, level: 5 });
    expect(deeper.children[0]).not.toBe(second.children[0]);
  });

  it("costs the end of the text, not the whole of it, while a long message grows", () => {
    const paragraph = "A line of ordinary prose with *some* emphasis, `code` and a [link](https://example.com/x).\n\n";
    const long = paragraph.repeat(Math.ceil(200_000 / paragraph.length));
    markdown({ text: long, live: true });
    const started = performance.now();
    let text = long;
    for (let i = 0; i < 200; i++) {
      text += "fifty more characters of text arriving in a chunk ";
      markdown({ text, live: true });
    }
    // 200 calls: reading the whole text each time takes about 100 ms per call
    expect(performance.now() - started).toBeLessThan(2000);
    expect(toHtml(markdown({ text }))).toBe(toHtml(md(text)));
  });

  it("messages that begin alike, or where one begins with the whole of another, each keep what was drawn for them", () => {
    const opening = "Here is what I found.\n\n";
    const tail = "one\n\ntwo\n\nthree\n\nfour";
    // the first is short and complete, and the others start with all of it
    const short = opening.trim();
    const texts = [opening + "First answer.\n\n", opening + "Second answer.\n\n", opening];
    const grown = (k: number, round: number) => texts[k] + tail + " more".repeat(round);
    markdown({ text: short });
    const firsts = texts.map((_, k) => markdown({ text: grown(k, 0) }).children.slice(0, 2));
    for (let round = 1; round <= 4; round++) {
      expect(toHtml(markdown({ text: short }))).toBe(toHtml(md(short)));
      texts.forEach((_, k) => {
        const again = markdown({ text: grown(k, round) });
        expect(
          again.children.slice(0, 2).map((child, i) => child === firsts[k][i]),
          `message ${k}, round ${round}`,
        ).toEqual([true, true]);
        expect(toHtml(again)).toBe(toHtml(md(grown(k, round))));
      });
    }
  });

  it("remembers the sixteen messages drawn most recently, and reads an older one from the start again", () => {
    const text = (k: number) => `# Old message ${k}\n\nBody.\n\na\n\nb\n\nc\n\nd`;
    const first = markdown({ text: text(0) }).children[0];
    for (let k = 1; k <= 15; k++) markdown({ text: text(k) });
    expect(markdown({ text: text(0) + " and more" }).children[0]).toBe(first);
    for (let k = 1; k <= 16; k++) markdown({ text: text(k + 100) });
    const later = markdown({ text: text(0) + " and more still" });
    expect(later.children[0]).not.toBe(first);
    expect(toHtml(later)).toBe(toHtml(md(text(0) + " and more still")));
  });

  it("several messages can grow in turn without one disturbing another", () => {
    const texts = Array.from({ length: 6 }, (_, k) => `# Message ${k}\n\nBody ${k}.\n\n`);
    const firsts = texts.map((text) => markdown({ text: text + "a\n\nb\n\nc\n\nd" }).children[0]);
    for (let round = 0; round < 3; round++)
      texts.forEach((text, k) => {
        const again = markdown({ text: text + "a\n\nb\n\nc\n\nd" + " more".repeat(round + 1) });
        expect(again.children[0]).toBe(firsts[k]);
      });
  });
});

/* ── one line (`inline`) ───────────────────────────────────────────────────── */

describe("markdown inline: one line for a title, an option or a cell", () => {
  const line = (text: string, props: Partial<MarkdownProps> = {}) => markdown({ text, inline: true, ...props });
  const inner = (text: string, props: Partial<MarkdownProps> = {}) => line(text, props).children.map(show).join("");
  const BLOCKS = ["p", "div", "ul", "ol", "li", "pre", "blockquote", "table", "hr", "h1", "h2", "h3", "img", "br"];

  it("is a span holding inline syntax: emphasis, code, links and autolinks", () => {
    const root = line("Fix **#42** in `runner.ts`, see [the issue](https://example.com/42) or <https://example.com>");
    expect(root.tag).toBe("span");
    expect(root.attrs["data-part"]).toBe("prose");
    expect(root.children.map(show).join("")).toBe(
      `Fix <strong>#42</strong> in <code>runner.ts</code>, see ${link("https://example.com/42", "the issue")} or ` +
        link("https://example.com", "https://example.com"),
    );
  });
  it("reads block syntax as text: a heading, a list, a quote, a fence and a rule stay their characters", () => {
    const text = "# Title\n- item\n> quote\n```\ncode\n```\n---\n| a | b |";
    const root = line(text);
    for (const tag of BLOCKS) expect(all(root, tag), tag).toEqual([]);
    // a fence on one line is a code span, as backticks are anywhere in a sentence
    expect(textOf(root)).toBe("# Title - item > quote code --- | a | b |");
    expect(all(root, "code").map(textOf)).toEqual(["code"]);
  });
  it("turns every line end into one space, a hard break too", () => {
    expect(inner("one\ntwo  \nthree\\\nfour\r\nfive \n  six")).toBe("one two three four five six");
  });
  it("draws an image as its alt text, inside a link too", () => {
    expect(
      inner("![a chart](https://example.com/c.png) and [![logo](https://example.com/l.png)](https://example.com)"),
    ).toBe(`a chart and ${link("https://example.com", "logo")}`);
  });
  it("is as safe as the block reader: raw HTML is text, a script link is no link, the app's schemes are kept", () => {
    const root = line('<img src=x onerror="alert(1)"> [x](javascript:alert(1)) [run](tower://run/42)');
    expect(all(root, "img")).toEqual([]);
    expect(textOf(root)).toContain('<img src=x onerror="alert(1)">');
    expect(all(root, "a")).toEqual([]);
    expect(all(line("[run](tower://run/42)", { schemes: ["tower"] }), "a").map((a) => a.attrs.href)).toEqual([
      "tower://run/42",
    ]);
    expect(all(line("[x](javascript:alert(1))", { schemes: ["javascript"] }), "a")).toEqual([]);
  });
  it("takes the class, and empty or missing text is an empty span", () => {
    expect(line("Title", { class: "font-medium" }).attrs.class).toContain("font-medium");
    expect(line("Title").attrs.class).toContain("prose");
    for (const text of ["", undefined as unknown as string, 42 as unknown as string]) {
      const root = line(text);
      expect(root.tag).toBe("span");
      expect(root.children).toEqual([]);
    }
  });
  it("shows the cursor at the end while live, and nothing else of a block", () => {
    const root = line("Thinking about **it", { live: true });
    expect(cursors(root)).toHaveLength(1);
    expect(root.children[root.children.length - 1]).toBe(cursors(root)[0]);
    expect(toHtml(root)).not.toMatch(/<(p|div)\b/);
  });
  it("without inline, the same text is still blocks", () => {
    expect(md("# Title\n\nText").tag).toBe("div");
    expect(kinds("# Title\n\nText")).toEqual(["heading", "paragraph"]);
  });
});
