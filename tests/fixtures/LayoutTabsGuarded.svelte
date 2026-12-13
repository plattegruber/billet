<script lang="ts">
  // Strict control in Svelte: a function binding, whose setter may refuse the change.
  import Tab from "../../src/svelte/Tab.svelte";
  import TabList from "../../src/svelte/TabList.svelte";
  import TabPanel from "../../src/svelte/TabPanel.svelte";
  import Tabs from "../../src/svelte/Tabs.svelte";
  let { onChange, allow = true }: { onChange?: (id: string) => void; allow?: boolean } = $props();
  let selected = $state("a");
</script>

<Tabs
  bind:selected={
    () => selected,
    (id) => {
      if (allow && id) selected = id;
    }
  }
  {onChange}
>
  <TabList label="Fixture">
    <Tab id="a">Tab a</Tab>
    <Tab id="b">Tab b</Tab>
  </TabList>
  <TabPanel id="a">Panel a</TabPanel>
  <TabPanel id="b">Panel b</TabPanel>
</Tabs>
