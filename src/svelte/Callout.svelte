<script lang="ts">
  import type { Snippet } from "svelte";
  import type { HTMLAttributes } from "svelte/elements";
  import { CALLOUT, calloutHead, calloutRole, type CalloutProps } from "../core/ui/callout";
  import View from "./View.svelte";

  // `children` is the actions slot after the text: a retry button, a link.
  let {
    status,
    title,
    detail,
    live = true,
    class: className,
    children,
    ...rest
  }: CalloutProps & Omit<HTMLAttributes<HTMLDivElement>, "class" | "title"> & { children?: Snippet } = $props();
</script>

<div role={live ? calloutRole(status) : undefined} {...rest} class={CALLOUT.root(status, className)}>
  <View node={calloutHead({ status, title, detail })} />
  {#if children}<div data-part="actions" class={CALLOUT.actions}>{@render children()}</div>{/if}
</div>
