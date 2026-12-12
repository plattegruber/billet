<script lang="ts">
  import { taskGraph, type TaskGraphProps } from "@/core";
  import Chart from "./Chart.svelte";

  let { class: className, ...props }: TaskGraphProps & { class?: string } = $props();
</script>

<Chart chart={taskGraph} {props} class={className} />
