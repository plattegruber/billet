<script lang="ts">
  import { icon, type IconProps } from "../core/ui/icon";
  import View from "./View.svelte";

  let props: IconProps = $props();
</script>

<View node={icon(props)} />
