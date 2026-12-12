<script lang="ts">
  import type { Snippet } from "svelte";
  import { TABS } from "../core/ui/tabs";
  import { getTabs } from "./tabs-context";

  let { id, class: className, children }: { id: string; class?: string; children?: Snippet } = $props();
  const tabs = getTabs();
</script>

{#if tabs.selected === id}
  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <div
    role="tabpanel"
    id="{tabs.baseId}-panel-{id}"
    aria-labelledby="{tabs.baseId}-tab-{id}"
    tabindex="0"
    class={TABS.panel(className)}
  >
    {@render children?.()}
  </div>
{/if}
