<script lang="ts">
  import { numberTicker, type NumberTickerProps } from "@/core";
  import View from "./View.svelte";

  let props: NumberTickerProps = $props();
</script>

<View node={numberTicker(props)} />
