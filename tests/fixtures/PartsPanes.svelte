<script lang="ts">
  import Pane from "../../src/svelte/Pane.svelte";
  import Panes from "../../src/svelte/Panes.svelte";
  let { columns, style, label, scroll }: { columns?: string; style?: string; label?: string; scroll?: boolean } =
    $props();
</script>

<Panes {columns} {style} data-id="panes">
  <Pane {label} {scroll}><p>Chat</p></Pane>
  <Pane><p>Canvas</p></Pane>
</Panes>
