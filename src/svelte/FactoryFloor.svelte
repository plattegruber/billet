<script lang="ts">
  // A whole production line drawn from a `stations` array.
  import { factoryFloor, isoScene, type FactoryFloorProps } from "@/core";
  import View from "./View.svelte";

  let props: FactoryFloorProps = $props();
  const id = $props.id();
</script>

<View node={isoScene(factoryFloor(props), `bl${id}`)} />
