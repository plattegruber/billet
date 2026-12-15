<script lang="ts">
  import Field from "../../src/svelte/Field.svelte";
  import Input from "../../src/svelte/Input.svelte";
  let { suggestions, list }: { suggestions?: string[]; list?: string } = $props();
</script>

<Field label="Model"><Input {suggestions} {list} /></Field>
<Input aria-label="Other" {suggestions} />
