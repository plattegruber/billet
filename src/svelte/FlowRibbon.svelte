<script lang="ts">
  import { flowRibbon, type FlowRibbonProps } from "@/core";
  import Chart from "./Chart.svelte";

  let { class: className, ...props }: FlowRibbonProps & { class?: string } = $props();
</script>

<Chart chart={flowRibbon} {props} class={className} />
