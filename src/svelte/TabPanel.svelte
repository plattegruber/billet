<script lang="ts">
  import type { Snippet } from "svelte";
  import type { HTMLAttributes } from "svelte/elements";
  import { TABS } from "../core/ui/tabs";
  import { getTabs } from "./tabs-context";

  interface Props extends Omit<HTMLAttributes<HTMLDivElement>, "class" | "id" | "role"> {
    /** Matches the `id` of its `Tab`. */
    id: string;
    class?: string;
    children?: Snippet;
  }
  let { id, class: className, children, ...rest }: Props = $props();
  const tabs = getTabs();
</script>

{#if tabs.current === id}
  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <div
    {...rest}
    role="tabpanel"
    id="{tabs.baseId}-panel-{id}"
    aria-labelledby="{tabs.baseId}-tab-{id}"
    tabindex="0"
    class={TABS.panel(className)}
  >
    {@render children?.()}
  </div>
{/if}
