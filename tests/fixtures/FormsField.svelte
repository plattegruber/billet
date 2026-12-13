<script lang="ts">
  import Field from "../../src/svelte/Field.svelte";
  import Input from "../../src/svelte/Input.svelte";
  import Select from "../../src/svelte/Select.svelte";
  import Switch from "../../src/svelte/Switch.svelte";
  let {
    control = "input",
    controlId,
    describedby,
    ...field
  }: {
    label: string;
    hint?: string;
    error?: string;
    required?: boolean;
    class?: string;
    /** Which control sits in the field; changing it replaces the element. */
    control?: "input" | "select" | "switch";
    controlId?: string;
    describedby?: string;
  } = $props();
</script>

<Field {...field}>
  {#if control === "select"}
    <Select name="branch"><option>main</option></Select>
  {:else if control === "switch"}
    <Switch name="live">Live</Switch>
  {:else}
    <Input name="branch" id={controlId} aria-describedby={describedby} />
  {/if}
</Field>
