<script lang="ts">
  import { statusLamp, type StatusLampProps } from "@/core";
  import View from "./View.svelte";

  let props: StatusLampProps = $props();
</script>

<View node={statusLamp(props)} />
