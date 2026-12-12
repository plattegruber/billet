<script lang="ts">
  import { trendChart, type TrendChartProps } from "@/core";
  import Chart from "./Chart.svelte";

  let { class: className, ...props }: TrendChartProps & { class?: string } = $props();
</script>

<Chart chart={trendChart} {props} class={className} />
