<script lang="ts">
  import { identityPlate, type IdentityPlateProps } from "../core/ui/identity-plate";
  import View from "./View.svelte";

  let props: IdentityPlateProps = $props();
</script>

<View node={identityPlate(props)} />
