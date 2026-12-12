<script lang="ts">
  import Tab from "../../src/svelte/Tab.svelte";
  import TabList from "../../src/svelte/TabList.svelte";
  import TabPanel from "../../src/svelte/TabPanel.svelte";
  import Tabs from "../../src/svelte/Tabs.svelte";
  let {
    disabled = [],
    hidden = [],
    selected,
  }: { disabled?: string[]; hidden?: string[]; selected?: string } = $props();
  const ids = ["a", "b", "c"];
</script>

<Tabs {selected}>
  <TabList aria-label="Fixture">
    {#each ids.filter((id) => !hidden.includes(id)) as id (id)}
      <Tab {id} disabled={disabled.includes(id)}>Tab {id}</Tab>
    {/each}
  </TabList>
  {#each ids as id (id)}<TabPanel {id}>Panel {id}</TabPanel>{/each}
</Tabs>
