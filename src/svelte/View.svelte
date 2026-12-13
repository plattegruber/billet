<script module lang="ts">
  import type { VNode } from "../core/vnode";

  /** Elements that never have content: rendered without a children block. */
  const VOID = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"]);
  /** Input types whose `value` is what the control submits, never something the reader edits: it stays the view's. */
  const FIXED_VALUE = new Set(["button", "checkbox", "hidden", "image", "radio", "reset", "submit"]);
  const CONTROL = new Set(["input", "textarea", "option", "details"]);

  /**
   * Form controls are the reader's. What a view writes on them (`value` on an input, `checked`, `selected` on an
   * option) is where the control starts and what `form.reset()` goes back to, so it is written as the DEFAULT:
   * rendering again never overwrites what was typed or chosen. `hadValue`: this input had a default before.
   */
  function controlAttrs(node: VNode, hadValue: boolean): Record<string, unknown> {
    const { tag, attrs } = node;
    const out: Record<string, unknown> = {};
    const editable = tag === "input" && !FIXED_VALUE.has(String(attrs.type));
    for (const key in attrs) {
      const v = attrs[key];
      if (tag === "input" && key === "checked") out.defaultChecked = true;
      else if (editable && key === "value") out.defaultValue = String(v);
      // h() writes true as "", which Svelte reads as "not selected"
      else if (tag === "option" && key === "selected") out.selected = true;
      // asked for through `opener`, so a view that stops passing it does not close what is open
      else if (tag === "details" && key === "open") continue;
      // as text, a number is written as an attribute: the property (`minLength`, `rows`, `size`) throws on a value it dislikes
      else out[key] = typeof v === "number" && key !== "value" ? String(v) : v;
    }
    // a default that is no longer given is cleared; left out, Svelte would write the text "null"
    if (editable && hadValue && !("value" in attrs)) out.defaultValue = "";
    return out;
  }

  /** `open` on `<details>` asks for it to be opened; it is not a state to hold. Runs when the request appears, not on every render. */
  function opener(el: HTMLDetailsElement, open: boolean) {
    let asked = false;
    const apply = (wanted: boolean) => {
      if (wanted && !asked) el.open = true;
      asked = wanted;
    };
    apply(open);
    return { update: apply };
  }
</script>

<script lang="ts">
  // Turns a core VNode (or a list of them) into DOM. Keyed, so elements and their running animations survive updates.
  import { styleToString, type VChild } from "../core/vnode";
  import Self from "./View.svelte";

  let { node, svg = false }: { node: VChild | VChild[]; svg?: boolean } = $props();
  const keyOf = (c: VChild, i: number) => (typeof c === "string" ? `t:${i}` : c.key !== undefined ? `k:${c.key}` : `i:${i}`);
  let hadValue = false;
  const attrsOf = (n: VNode) => {
    if (!CONTROL.has(n.tag)) return n.attrs;
    const out = controlAttrs(n, hadValue);
    hadValue ||= "defaultValue" in out;
    return out;
  };
</script>

{#if Array.isArray(node)}{#each node as c, i (keyOf(c, i))}<Self node={c} {svg} />{/each}{:else if typeof node === "string"}{node}{:else if VOID.has(node.tag)}<svelte:element this={node.tag} {...attrsOf(node)} style={styleToString(node.style) || undefined} />{:else if node.tag === "details"}<details {...attrsOf(node)} use:opener={"open" in node.attrs} style={styleToString(node.style) || undefined}>{#each node.children as c, i (keyOf(c, i))}<Self node={c} {svg} />{/each}</details>{:else}{@const inSvg = svg || node.tag === "svg"}<svelte:element this={node.tag} xmlns={inSvg ? "http://www.w3.org/2000/svg" : undefined} {...attrsOf(node)} style={styleToString(node.style) || undefined}>{#each node.children as c, i (keyOf(c, i))}<Self node={c} svg={inSvg} />{/each}</svelte:element>{/if}
