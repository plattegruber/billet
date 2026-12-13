<script lang="ts">
  import type { Snippet } from "svelte";
  import type { HTMLAttributes } from "svelte/elements";
  import { EMPTY_STATE, emptyStateHead, type EmptyStateProps } from "../core/ui/empty-state";
  import View from "./View.svelte";

  // `children` is the actions slot under the text: the button that fills the region.
  let {
    title,
    detail,
    class: className,
    children,
    ...rest
  }: EmptyStateProps & Omit<HTMLAttributes<HTMLDivElement>, "class" | "title"> & { children?: Snippet } = $props();
</script>

<div {...rest} class={EMPTY_STATE.root(className)}>
  <View node={emptyStateHead({ title, detail })} />
  {#if children}<div data-part="actions" class={EMPTY_STATE.actions}>{@render children()}</div>{/if}
</div>
