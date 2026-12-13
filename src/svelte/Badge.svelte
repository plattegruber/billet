<script lang="ts">
  import type { Snippet } from "svelte";
  import type { HTMLAttributes } from "svelte/elements";
  import { badgeClass, badgeTextClass, type BadgeOptions } from "../core/ui/badge";

  let {
    tone,
    variant,
    class: className,
    children,
    ...rest
  }: BadgeOptions & Omit<HTMLAttributes<HTMLSpanElement>, "class"> & { children?: Snippet } = $props();
</script>

<span {...rest} class={badgeClass({ tone, variant, class: className })}>
  <span class={badgeTextClass(variant)}>{@render children?.()}</span>
</span>
