<script lang="ts">
  import type { Snippet } from "svelte";
  import type { HTMLButtonAttributes } from "svelte/elements";
  import { BUTTON_CONTENT_CLASS, BUTTON_PENDING_CLASS, buttonClass, type ButtonOptions } from "../core/ui/button";

  let {
    variant,
    size,
    pending,
    class: className,
    children,
    onclick,
    ...rest
  }: ButtonOptions & Omit<HTMLButtonAttributes, "class"> & { children?: Snippet } = $props();
</script>

<button
  type="button"
  {...rest}
  aria-busy={pending || undefined}
  onclick={pending ? undefined : onclick}
  class={buttonClass({ variant, size, pending, class: className })}
>
  {#if pending}<span aria-hidden="true" class={BUTTON_PENDING_CLASS}></span>{/if}
  <span class={BUTTON_CONTENT_CLASS}>{@render children?.()}</span>
</button>
