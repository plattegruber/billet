<script lang="ts">
  import { sparkline, type SparklineProps } from "../core/charts/sparkline";
  import Chart from "./Chart.svelte";

  let { class: className, ...props }: SparklineProps & { class?: string } = $props();
</script>

<Chart chart={sparkline} {props} class={className} />
