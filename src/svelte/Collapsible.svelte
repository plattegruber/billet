<script lang="ts">
  // A section that opens and closes, whose header row also holds actions that stay pressable while it is closed. The
  // toggle is a native <button> inside the heading; the body is `hidden` while closed. With no children, the title
  // is shown without a toggle: for a body only some items have, pass `children={has ? body : undefined}` with a
  // snippet declared beside the tag (content inside the tag is always a body). For a plain section with nothing
  // beside its title, use Disclosure (native <details>).
  // `open` behaves like a native Svelte input value: a press moves on even when it is not bound. An app that must be
  // able to refuse a change binds a function pair: bind:open={() => open, (next) => { if (ok) open = next; }}.
  import { untrack, type Snippet } from "svelte";
  import type { HTMLAttributes } from "svelte/elements";
  import { COLLAPSIBLE, collapsibleIds, type CollapsibleOptions } from "../core/ui/collapsible";
  import { icon } from "../core/ui/icon";
  import View from "./View.svelte";

  interface Props extends CollapsibleOptions, Omit<HTMLAttributes<HTMLDivElement>, "class" | "title"> {
    /** The heading: what the toggle says. */
    title: string | Snippet;
    /** Beside the title, outside the toggle: they stay visible and pressable while the body is closed. */
    actions?: Snippet;
    /** Under the header, shown closed or open: a line of context, badges. */
    detail?: string | Snippet;
    /** Called with the state the reader asked for. */
    onOpenChange?: (open: boolean) => void;
    children?: Snippet;
  }
  let {
    title,
    actions,
    detail,
    open = $bindable(),
    defaultOpen,
    onOpenChange,
    level = 3,
    class: className,
    children,
    ...rest
  }: Props = $props();
  const base = $props.id();
  const ids = collapsibleIds(base);
  let own = $state(untrack(() => defaultOpen ?? false));
  const shown = $derived(open ?? own);
  function toggle() {
    const next = !shown;
    if (open === undefined) own = next;
    else open = next;
    onOpenChange?.(next);
  }
</script>

{#snippet titleText()}
  <span data-part="title" class={COLLAPSIBLE.title}>
    {#if typeof title === "string"}{title}{:else}{@render title()}{/if}
  </span>
{/snippet}

<div {...rest} class={COLLAPSIBLE.root(className)}>
  <div data-part="header" class={COLLAPSIBLE.header}>
    <svelte:element this={`h${level}`} id={ids.title} class={COLLAPSIBLE.heading}>
      {#if children}
        <button
          type="button"
          aria-expanded={shown}
          aria-controls={ids.body}
          class={COLLAPSIBLE.toggle}
          onclick={toggle}
        >
          <View node={icon({ name: "chevron-right", class: COLLAPSIBLE.chevron })} />
          {@render titleText()}
        </button>
      {:else}
        <span class={COLLAPSIBLE.still}>
          <span aria-hidden="true" class={COLLAPSIBLE.gap}></span>
          {@render titleText()}
        </span>
      {/if}
    </svelte:element>
    {#if actions}<div data-part="actions" class={COLLAPSIBLE.actions}>{@render actions()}</div>{/if}
  </div>
  {#if detail}
    <div data-part="detail" class={COLLAPSIBLE.detail}>
      {#if typeof detail === "string"}{detail}{:else}{@render detail()}{/if}
    </div>
  {/if}
  {#if children}
    <div id={ids.body} data-part="body" hidden={!shown} class={COLLAPSIBLE.body}>{@render children()}</div>
  {/if}
</div>
