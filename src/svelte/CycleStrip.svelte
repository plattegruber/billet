<script lang="ts">
  import { cycleStrip, type CycleStripProps } from "../core/charts/cycle-strip";
  import Chart from "./Chart.svelte";

  let { class: className, ...props }: CycleStripProps & { class?: string } = $props();
</script>

<Chart chart={cycleStrip} {props} class={className} />
