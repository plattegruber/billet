<script lang="ts">
  // A dependency graph. With onSelect, every node is a button; a node with an href is a link.
  import { taskGraph, type TaskGraphProps } from "../core/charts/task-graph";
  import { attachSelect, type SelectHandlers } from "../core/ui/selectable";
  import Chart from "./Chart.svelte";

  let {
    class: className,
    onSelect,
    ...props
  }: Omit<TaskGraphProps, "selectable"> & SelectHandlers & { class?: string } = $props();
  let el: HTMLDivElement;
  $effect(() => attachSelect(el, { onSelect: (id) => onSelect?.(id) }));
</script>

<div bind:this={el} class="contents">
  <Chart chart={taskGraph} props={{ ...props, selectable: !!onSelect }} class={className} />
</div>
