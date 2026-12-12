<script lang="ts">
  // Compose as <Tabs><TabList><Tab id>…</Tab></TabList><TabPanel id>…</TabPanel></Tabs>.
  import type { Snippet } from "svelte";
  import { TABS, resolveTab } from "../core/ui/tabs";
  import { setTabs } from "./tabs-context";

  let {
    selected = $bindable(),
    class: className,
    children,
  }: { selected?: string; class?: string; children?: Snippet } = $props();
  const baseId = $props.id();
  let tabs = $state.raw<{ id: string; disabled: () => boolean }[]>([]);
  const current = $derived(
    resolveTab(
      selected,
      tabs.map((t) => ({ id: t.id, disabled: t.disabled() })),
    ),
  );
  // keep a bound `selected` honest when its tab is removed or disabled
  $effect(() => {
    if (current !== undefined && current !== selected) selected = current;
  });
  setTabs({
    baseId,
    get current() {
      return current;
    },
    select: (id) => (selected = id),
    register: (id, disabled) => {
      const entry = { id, disabled };
      tabs = [...tabs, entry];
      return () => (tabs = tabs.filter((t) => t !== entry));
    },
  });
</script>

<div class={TABS.root(className)}>{@render children?.()}</div>
