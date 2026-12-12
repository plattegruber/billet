<script lang="ts">
  import { numberTicker, type NumberTickerProps } from "../core/ui/number-ticker";
  import View from "./View.svelte";

  let props: NumberTickerProps = $props();
</script>

<View node={numberTicker(props)} />
