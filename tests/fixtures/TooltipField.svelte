<script lang="ts">
  import Tooltip from "../../src/svelte/Tooltip.svelte";
  let { swap = false }: { swap?: boolean } = $props();
</script>

<Tooltip content="Shortcut: R">
  {#if swap}
    <button id="second">Second</button>
  {:else}
    <input id="first" aria-describedby="hint" />
  {/if}
</Tooltip>
<p id="hint">Hint</p>
