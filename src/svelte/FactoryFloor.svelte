<script lang="ts">
  // A whole production line drawn from a `stations` array. With onSelect, stations and items are buttons.
  import { factoryFloor, type FactoryFloorProps } from "../core/iso/factory-floor";
  import type { SelectHandlers } from "../core/ui/selectable";
  import IsoScene from "./IsoScene.svelte";

  let { onSelect, ...props }: Omit<FactoryFloorProps, "selectable"> & SelectHandlers = $props();
</script>

<IsoScene {...factoryFloor({ ...props, selectable: !!onSelect })} {onSelect} />
