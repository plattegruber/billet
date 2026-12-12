<script lang="ts">
  import { yieldGauge, type YieldGaugeProps } from "../core/charts/yield-gauge";
  import Chart from "./Chart.svelte";

  let { class: className, ...props }: YieldGaugeProps & { class?: string } = $props();
</script>

<Chart chart={yieldGauge} {props} class={className} />
