<script lang="ts">
  import { dataTable, tableIntent, type DataTableProps } from "../core/ui/data-table";
  import View from "./View.svelte";

  // `onSort`: a sortable header was pressed; apply it with the core's `nextSort` and `sortRows`. `onSelect` makes rows pressable.
  let {
    onSort,
    onSelect,
    ...props
  }: Omit<DataTableProps, "selectable"> & { onSort?: (column: string) => void; onSelect?: (id: string) => void } =
    $props();
</script>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div
  onclick={(e) => {
    const intent = tableIntent(e.target);
    if (intent && "sort" in intent) onSort?.(intent.sort);
    else if (intent) onSelect?.(intent.select);
  }}
>
  <View node={dataTable({ ...props, selectable: !!onSelect })} />
</div>
