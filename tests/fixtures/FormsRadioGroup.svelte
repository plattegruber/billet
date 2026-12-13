<script lang="ts">
  import type { ComponentProps } from "svelte";
  import RadioGroup from "../../src/svelte/RadioGroup.svelte";
  let props: ComponentProps<typeof RadioGroup> = $props();
</script>

<form><RadioGroup {...props} /></form>
