// @vitest-environment node
// The two renderers where there is no page: what a server sends for a VNode has to be the markup `toHtml` writes,
// so a form arrives filled in and a disclosure arrives open before any script runs.
import { renderToStaticMarkup } from "react-dom/server";
import { render as renderSvelte } from "svelte/server";
import { describe, expect, it } from "vitest";
import { disclosure } from "../src/core/ui/disclosure";
import { markdown } from "../src/core/ui/markdown";
import { h, toHtml, type VNode } from "../src/core/vnode";
import { render } from "../src/react/view";
import View from "../src/svelte/View.svelte";

const SERVERS: Record<string, (node: VNode) => string> = {
  react: (node) => renderToStaticMarkup(render(node)),
  // Svelte marks its blocks with comments, which are not part of what the reader gets
  svelte: (node) => renderSvelte(View, { props: { node } }).body.replace(/<!--.*?-->/g, ""),
};

const form = () =>
  h(
    "form",
    { novalidate: true },
    h("input", { type: "text", name: "t", value: "draft", minlength: 2 }),
    h("input", { type: "number", name: "n", value: 0 }),
    h("input", { type: "checkbox", name: "c", value: "yes", checked: true }),
    h("input", { type: "checkbox", name: "off" }),
    h("input", { type: "radio", name: "r", value: "x", checked: true }),
    h("input", { type: "hidden", name: "h", value: "token" }),
    h(
      "select",
      { name: "s" },
      h("option", { value: "a" }, "A"),
      h("optgroup", { label: "More" }, h("option", { value: "b", selected: true }, "B")),
    ),
    h(
      "select",
      { name: "m", multiple: true },
      h("option", { value: "a", selected: true }, "A"),
      h("option", { value: "b" }, "B"),
      h("option", { value: "c", selected: true }, "C"),
    ),
    h("textarea", { name: "ta", rows: 3 }, "first line\nsecond <line>"),
    h("textarea", { name: "empty" }),
  );

/** Parse markup the way a browser would, far enough to read attributes: one entry per start tag. */
function tags(html: string): Record<string, string | true>[] {
  return [...html.matchAll(/<([a-z]+)((?:\s+[^\s=>/]+(?:="[^"]*")?)*)\s*\/?>/g)].map((m) => {
    const attrs: Record<string, string | true> = { tag: m[1] };
    for (const a of m[2].matchAll(/([^\s=]+)(?:="([^"]*)")?/g)) attrs[a[1].toLowerCase()] = a[2] ?? true;
    return attrs;
  });
}
const named = (html: string, name: string) => tags(html).find((t) => t.name === name)!;

describe.each(Object.keys(SERVERS))("%s renderer on a server", (shell) => {
  const html = SERVERS[shell](form());

  it("sends every default in the markup, under the attribute a browser reads it from", () => {
    expect(named(html, "t")).toMatchObject({ tag: "input", type: "text", value: "draft", minlength: "2" });
    expect(named(html, "n").value).toBe("0");
    expect(named(html, "c")).toMatchObject({ value: "yes", checked: "" });
    expect(named(html, "off")).not.toHaveProperty("checked");
    expect(named(html, "r")).toMatchObject({ value: "x", checked: "" });
    expect(named(html, "h").value).toBe("token");
    expect(named(html, "ta").rows).toBe("3");
    expect(html).toMatch(/<textarea[^>]*name="ta"[^>]*>\n?first line\nsecond &lt;line(?:>|&gt;)<\/textarea>/);
    expect(html).toMatch(/<textarea[^>]*name="empty"[^>]*><\/textarea>/);
    const options = tags(html).filter((t) => t.tag === "option");
    expect(options.map((o) => [o.value, "selected" in o])).toEqual([
      ["a", false],
      ["b", true],
      ["a", true],
      ["b", false],
      ["c", true],
    ]);
  });

  it("writes nothing a browser does not know: no `defaultvalue`, `defaultchecked` or stray `value` on a textarea", () => {
    const names = new Set(tags(html).flatMap((t) => Object.keys(t)));
    expect([...names].filter((n) => n.startsWith("default"))).toEqual([]);
    expect(named(html, "ta")).not.toHaveProperty("value");
    expect(named(html, "empty")).not.toHaveProperty("value");
  });

  it("a disclosure that asks to be open arrives open, and one that does not arrives closed", () => {
    const open = SERVERS[shell](disclosure({ summary: "Run tests", open: true }, "output"));
    const closed = SERVERS[shell](disclosure({ summary: "Run tests" }, "output"));
    expect(tags(open)[0]).toMatchObject({ tag: "details", open: "" });
    expect(tags(closed)[0]).not.toHaveProperty("open");
  });

  it("a Markdown task list arrives with its boxes ticked", () => {
    const boxes = tags(SERVERS[shell](markdown({ text: "- [x] done\n- [ ] open" }))).filter((t) => t.tag === "input");
    expect(boxes.map((b) => ["checked" in b, "disabled" in b])).toEqual([
      [true, true],
      [false, true],
    ]);
  });

  it("says what `toHtml` says about the controls", () => {
    const want = tags(toHtml(form())).filter((t) => t.tag !== "form");
    const got = tags(html).filter((t) => t.tag !== "form");
    expect(got).toEqual(want);
  });
});
