<script lang="ts">
  import type { Snippet } from "svelte";
  import { TABS } from "../core/ui/tabs";

  let {
    "aria-label": ariaLabel,
    class: className,
    children,
  }: { "aria-label"?: string; class?: string; children?: Snippet } = $props();
</script>

<div role="tablist" aria-label={ariaLabel} class={TABS.list(className)}>{@render children?.()}</div>
