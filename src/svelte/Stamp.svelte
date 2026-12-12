<script lang="ts">
  import { stamp, type StampProps } from "@/core";
  import View from "./View.svelte";

  let props: StampProps = $props();
</script>

<View node={stamp(props)} />
