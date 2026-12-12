<script lang="ts">
  import { loadMatrix, type LoadMatrixProps } from "@/core";
  import Chart from "./Chart.svelte";

  let { class: className, ...props }: LoadMatrixProps & { class?: string } = $props();
</script>

<Chart chart={loadMatrix} {props} class={className} />
