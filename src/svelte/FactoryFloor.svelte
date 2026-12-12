<script lang="ts">
  // A whole production line drawn from a `stations` array.
  import { factoryFloor, type FactoryFloorProps } from "../core/iso/factory-floor";
  import { isoScene } from "../core/iso/scene";
  import View from "./View.svelte";

  let props: FactoryFloorProps = $props();
  const id = $props.id();
</script>

<View node={isoScene(factoryFloor(props), `bl${id}`)} />
