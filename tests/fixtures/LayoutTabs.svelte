<script lang="ts">
  import Tab from "../../src/svelte/Tab.svelte";
  import TabList from "../../src/svelte/TabList.svelte";
  import TabPanel from "../../src/svelte/TabPanel.svelte";
  import Tabs from "../../src/svelte/Tabs.svelte";
  let {
    selected,
    defaultSelected,
    onChange,
    disabled = [],
  }: { selected?: string; defaultSelected?: string; onChange?: (id: string) => void; disabled?: string[] } = $props();
  const ids = ["a", "b", "c"];
</script>

<Tabs {selected} {defaultSelected} {onChange}>
  <TabList label="Fixture" data-testid="list">
    {#each ids as id (id)}
      <Tab {id} disabled={disabled.includes(id)} data-kind="tab" aria-label={id === "c" ? "Third" : undefined}>
        Tab {id}
      </Tab>
    {/each}
  </TabList>
  {#each ids as id (id)}<TabPanel {id} data-kind="panel">Panel {id}</TabPanel>{/each}
</Tabs>
