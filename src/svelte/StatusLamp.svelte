<script lang="ts">
  import { statusLamp, type StatusLampProps } from "../core/ui/status-lamp";
  import View from "./View.svelte";

  let props: StatusLampProps = $props();
</script>

<View node={statusLamp(props)} />
