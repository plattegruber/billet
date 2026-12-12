<script lang="ts">
  import { timeline, type TimelineProps } from "../core/charts/timeline";
  import Chart from "./Chart.svelte";

  let { class: className, ...props }: TimelineProps & { class?: string } = $props();
</script>

<Chart chart={timeline} {props} class={className} />
