<script lang="ts">
  // Tabs whose ids change in place: an unkeyed list, so Svelte keeps each Tab and TabPanel and hands it a new id.
  import Tab from "../../src/svelte/Tab.svelte";
  import TabList from "../../src/svelte/TabList.svelte";
  import TabPanel from "../../src/svelte/TabPanel.svelte";
  import Tabs from "../../src/svelte/Tabs.svelte";
  let { ids = ["a", "b"] }: { ids?: string[] } = $props();
</script>

<Tabs>
  <TabList label="Layout">
    {#each ids as id}<Tab {id}>Tab {id}</Tab>{/each}
  </TabList>
  {#each ids as id}<TabPanel {id}>Panel {id}</TabPanel>{/each}
</Tabs>
