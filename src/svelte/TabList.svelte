<script lang="ts">
  import type { Snippet } from "svelte";
  import type { HTMLAttributes } from "svelte/elements";
  import { TABS } from "../core/ui/tabs";

  interface Props extends Omit<HTMLAttributes<HTMLDivElement>, "class"> {
    /** Names the set of tabs for assistive technology. */
    label?: string;
    class?: string;
    children?: Snippet;
  }
  let { label, class: className, children, ...rest }: Props = $props();
</script>

<div role="tablist" aria-label={label} {...rest} class={TABS.list(className)}>{@render children?.()}</div>
