<script lang="ts">
  import type { Snippet } from "svelte";
  import { badgeClass, badgeTextClass, type BadgeOptions } from "../core/ui/badge";

  let { tone, variant, class: className, children }: BadgeOptions & { children?: Snippet } = $props();
</script>

<span class={badgeClass({ tone, variant, class: className })}>
  <span class={badgeTextClass(variant)}>{@render children?.()}</span>
</span>
