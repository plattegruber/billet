<script lang="ts">
  // A section that opens and closes, on native <details>. Native attributes pass through: give several the same
  // `name` and the browser keeps only one of them open.
  import type { Snippet } from "svelte";
  import type { HTMLDetailsAttributes } from "svelte/elements";
  import { DISCLOSURE, type DisclosureOptions } from "../core/ui/disclosure";
  import { icon } from "../core/ui/icon";
  import View from "./View.svelte";

  interface Props extends DisclosureOptions, Omit<HTMLDetailsAttributes, "class" | "open" | "ontoggle" | "bind:open"> {
    /** The row that is always visible. */
    summary: string | Snippet;
    /** Called with the new state when the reader (or the browser) opens or closes it. */
    onToggle?: (open: boolean) => void;
    children?: Snippet;
  }
  let { summary, open = $bindable(), defaultOpen, onToggle, class: className, children, ...rest }: Props = $props();
  // what the element was last known to be, so only a change the reader (or the browser) made is reported
  let known: boolean | undefined;
</script>

<details
  {...rest}
  open={open ?? defaultOpen}
  class={DISCLOSURE.root(className)}
  ontoggle={(e) => {
    const now = e.currentTarget.open;
    if (now === (open ?? known ?? defaultOpen ?? false)) return;
    known = now;
    if (open !== undefined) open = now;
    onToggle?.(now);
  }}
>
  <summary class={DISCLOSURE.summary}>
    <View node={icon({ name: "chevron-right", class: DISCLOSURE.chevron })} />
    <span data-part="label" class={DISCLOSURE.label}>
      {#if typeof summary === "string"}{summary}{:else}{@render summary()}{/if}
    </span>
  </summary>
  <div data-part="body" class={DISCLOSURE.body}>{@render children?.()}</div>
</details>
