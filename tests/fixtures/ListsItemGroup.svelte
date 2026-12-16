<script lang="ts">
  import ItemGroup from "../../src/svelte/ItemGroup.svelte";
  let {
    items,
    count,
    limit,
    empty,
    expanded,
    onExpandedChange,
  }: {
    items: string[];
    count?: number;
    limit?: number;
    empty?: string;
    expanded?: boolean;
    onExpandedChange?: (expanded: boolean) => void;
  } = $props();
</script>

{#snippet row(it: string, i: number)}
  <span>{it}</span><button type="button" data-row={i}>Open {it}</button>
{/snippet}

<ItemGroup
  title="Needs you"
  level={4}
  {items}
  {count}
  {limit}
  {empty}
  {expanded}
  {onExpandedChange}
  item={row}
  itemKey={(it) => it}
  data-id="group"
/>
