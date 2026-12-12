<script lang="ts">
  import { stamp, type StampProps } from "../core/ui/stamp";
  import View from "./View.svelte";

  let props: StampProps = $props();
</script>

<View node={stamp(props)} />
