<script lang="ts">
  import type { Snippet } from "svelte";
  import { cn } from "../core/cn";
  import { KBD_CLASS } from "../core/ui/kbd";

  let { class: className, children }: { class?: string; children?: Snippet } = $props();
</script>

<kbd class={cn(KBD_CLASS, className)}>{@render children?.()}</kbd>
