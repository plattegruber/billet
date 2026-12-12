<script lang="ts">
  import type { Snippet } from "svelte";
  import { KBD_CLASS, cn } from "@/core";

  let { class: className, children }: { class?: string; children?: Snippet } = $props();
</script>

<kbd class={cn(KBD_CLASS, className)}>{@render children?.()}</kbd>
