<script lang="ts">
  import { runTape, type RunTapeProps } from "@/core";
  import Chart from "./Chart.svelte";

  let { class: className, ...props }: RunTapeProps & { class?: string } = $props();
</script>

<Chart chart={runTape} {props} class={className} />
