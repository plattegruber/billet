<script lang="ts">
  import { meter, type MeterProps } from "../core/ui/meter";
  import View from "./View.svelte";

  let props: MeterProps = $props();
</script>

<View node={meter(props)} />
