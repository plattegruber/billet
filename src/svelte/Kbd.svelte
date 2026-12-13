<script lang="ts">
  import type { Snippet } from "svelte";
  import type { HTMLAttributes } from "svelte/elements";
  import { cn } from "../core/cn";
  import { KBD_CLASS } from "../core/ui/kbd";

  let {
    class: className,
    children,
    ...rest
  }: Omit<HTMLAttributes<HTMLElement>, "class"> & { class?: string; children?: Snippet } = $props();
</script>

<kbd {...rest} class={cn(KBD_CLASS, className)}>{@render children?.()}</kbd>
