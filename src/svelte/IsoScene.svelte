<script lang="ts">
  // The isometric canvas. Pass `parts` built with the core's iso* functions, in any order.
  import { isoScene, type IsoSceneProps } from "../core/iso/scene";
  import View from "./View.svelte";

  let props: IsoSceneProps = $props();
  const id = $props.id();
</script>

<View node={isoScene(props, `bl${id}`)} />
