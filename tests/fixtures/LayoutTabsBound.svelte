<script lang="ts">
  import Tab from "../../src/svelte/Tab.svelte";
  import TabList from "../../src/svelte/TabList.svelte";
  import TabPanel from "../../src/svelte/TabPanel.svelte";
  import Tabs from "../../src/svelte/Tabs.svelte";
  let { onChange }: { onChange?: (id: string) => void } = $props();
  let selected = $state("b");
</script>

<Tabs bind:selected {onChange}>
  <TabList label="Fixture">
    <Tab id="a">Tab a</Tab>
    <Tab id="b">Tab b</Tab>
  </TabList>
  <TabPanel id="a">Panel a</TabPanel>
  <TabPanel id="b">Panel b</TabPanel>
</Tabs>
<output>{selected}</output>
