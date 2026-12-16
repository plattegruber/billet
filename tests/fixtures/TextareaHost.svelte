<script lang="ts">
  // A Textarea with the props a test hands over, inside a form.
  import type { ComponentProps } from "svelte";
  import Textarea from "../../src/svelte/Textarea.svelte";
  let props: ComponentProps<typeof Textarea> = $props();
</script>

<form><Textarea {...props} /></form>
