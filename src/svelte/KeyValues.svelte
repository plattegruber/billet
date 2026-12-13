<script lang="ts">
  import { keyValues, type KeyValuesProps } from "../core/ui/key-values";
  import View from "./View.svelte";

  let props: KeyValuesProps = $props();
</script>

<View node={keyValues(props)} />
