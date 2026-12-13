<script lang="ts">
  import { diff, type DiffProps } from "../core/ui/diff";
  import View from "./View.svelte";

  let props: DiffProps = $props();
</script>

<View node={diff(props)} />
