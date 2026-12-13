<script lang="ts">
  import type { ComponentProps } from "svelte";
  import SchemaForm from "../../src/svelte/SchemaForm.svelte";
  let props: ComponentProps<typeof SchemaForm> = $props();
</script>

<form novalidate>
  <SchemaForm {...props} />
  <button type="submit">Send answer</button>
</form>
