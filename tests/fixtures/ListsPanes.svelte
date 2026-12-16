<script lang="ts">
  import Pane from "../../src/svelte/Pane.svelte";
  import Panes from "../../src/svelte/Panes.svelte";
  let { columns, hidden = false }: { columns?: string; hidden?: boolean } = $props();
</script>

<Panes {columns} data-id="panes">
  <Pane id="chat" label="Chat" collapsed={hidden}><p>Chat</p></Pane>
  <Pane label="Canvas"><p>Canvas</p></Pane>
  <Pane id="queue" label="Queue" collapsed={hidden}><p>Queue</p></Pane>
</Panes>
