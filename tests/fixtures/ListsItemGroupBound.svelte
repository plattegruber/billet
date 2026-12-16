<script lang="ts">
  // Strict control in Svelte: a function binding, whose setter may refuse the change.
  import ItemGroup from "../../src/svelte/ItemGroup.svelte";
  let { allow = true }: { allow?: boolean } = $props();
  let expanded = $state(false);
  const items = ["a", "b", "c", "d", "e"];
</script>

{#snippet row(it: string)}<span>{it}</span>{/snippet}

<ItemGroup
  title="Needs you"
  {items}
  item={row}
  bind:expanded={
    () => expanded,
    (next) => {
      if (allow) expanded = next ?? false;
    }
  }
/>
<output>{expanded ? "open" : "closed"}</output>
