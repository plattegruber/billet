<script lang="ts">
  // Compose as <Tabs><TabList><Tab id>…</Tab></TabList><TabPanel id>…</TabPanel></Tabs>.
  import type { Snippet } from "svelte";
  import { TABS } from "../core/ui/tabs";
  import { setTabs } from "./tabs-context";

  let {
    selected = $bindable(),
    class: className,
    children,
  }: { selected?: string; class?: string; children?: Snippet } = $props();
  const baseId = $props.id();
  setTabs({
    baseId,
    get selected() {
      return selected;
    },
    set selected(id) {
      selected = id;
    },
  });
</script>

<div class={TABS.root(className)}>{@render children?.()}</div>
