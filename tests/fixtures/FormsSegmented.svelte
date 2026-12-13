<script lang="ts">
  import type { ComponentProps } from "svelte";
  import Segmented from "../../src/svelte/Segmented.svelte";
  let props: ComponentProps<typeof Segmented> = $props();
</script>

<form><Segmented {...props} /></form>
