<script lang="ts">
  import { onDestroy, untrack, type Snippet } from "svelte";
  import { TABS, nextTabIndex } from "../core/ui/tabs";
  import { getTabs } from "./tabs-context";

  let {
    id,
    disabled,
    class: className,
    children,
  }: { id: string; disabled?: boolean; class?: string; children?: Snippet } = $props();
  const tabs = getTabs();
  // The list decides which tab is current, so a disabled or missing selection falls back to an enabled tab.
  onDestroy(
    tabs.register(
      untrack(() => id),
      () => !!disabled,
    ),
  );
  const isSelected = $derived(tabs.current === id);

  function onkeydown(e: KeyboardEvent & { currentTarget: HTMLButtonElement }) {
    const all = [...e.currentTarget.parentElement!.querySelectorAll<HTMLButtonElement>('[role="tab"]:not(:disabled)')];
    const next = nextTabIndex(e.key, all.indexOf(e.currentTarget), all.length);
    if (next === null) return;
    e.preventDefault();
    all[next].focus();
    tabs.select(all[next].dataset.tab!);
  }
</script>

<button
  type="button"
  role="tab"
  id="{tabs.baseId}-tab-{id}"
  data-tab={id}
  aria-selected={isSelected}
  aria-controls="{tabs.baseId}-panel-{id}"
  tabindex={isSelected ? 0 : -1}
  data-selected={isSelected ? "" : undefined}
  {disabled}
  class={TABS.tab(className)}
  onclick={() => tabs.select(id)}
  {onkeydown}
>
  {@render children?.()}
  <span aria-hidden="true" class={TABS.marker}></span>
</button>
