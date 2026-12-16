<script lang="ts">
  // Compose as <Tabs><TabList label="…"><Tab id>…</Tab></TabList><TabPanel id>…</TabPanel></Tabs>.
  // `selected` behaves like a native Svelte input value: a click moves on even when it is not bound. An app that
  // must be able to refuse a change binds a function pair: bind:selected={() => tab, (id) => { if (ok) tab = id; }}.
  import { untrack, type Snippet } from "svelte";
  import { TABS, resolveTab } from "../core/ui/tabs";
  import { setTabs } from "./tabs-context";

  interface Props {
    /** The id of the tab that is shown (bindable). Leave it out, or use `defaultSelected`, to let the tabs keep their own state. */
    selected?: string;
    /** The tab to start on when `selected` is not given. Default: the first enabled tab. */
    defaultSelected?: string;
    /** Called with the id of the tab that becomes current. */
    onChange?: (id: string) => void;
    class?: string;
    children?: Snippet;
  }
  let { selected = $bindable(), defaultSelected, onChange, class: className, children }: Props = $props();
  const baseId = $props.id();
  let tabs = $state.raw<{ id: () => string; disabled: () => boolean }[]>([]);
  const initial = untrack(() => defaultSelected);
  const wanted = $derived(selected ?? initial);
  const current = $derived(
    resolveTab(
      wanted,
      tabs.map((t) => ({ id: t.id(), disabled: t.disabled() })),
    ),
  );
  // keep `selected` honest: it starts on a real tab, and moves on when its tab is removed or disabled
  $effect(() => {
    if (current === undefined || current === selected) return;
    const moved = current !== wanted;
    selected = current;
    if (moved) untrack(() => onChange?.(current));
  });
  setTabs({
    baseId,
    get current() {
      return current;
    },
    select: (id) => {
      if (id === current) return;
      selected = id;
      onChange?.(id);
    },
    register: (id, disabled) => {
      const entry = { id, disabled };
      tabs = [...tabs, entry];
      return () => (tabs = tabs.filter((t) => t !== entry));
    },
  });
</script>

<div class={TABS.root(className)}>{@render children?.()}</div>
