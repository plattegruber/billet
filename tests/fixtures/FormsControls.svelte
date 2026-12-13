<script lang="ts">
  import Input from "../../src/svelte/Input.svelte";
  import Select from "../../src/svelte/Select.svelte";
  import Textarea from "../../src/svelte/Textarea.svelte";
  let {
    invalid,
    ariaInvalid,
    autosize,
    rows,
    size,
    class: className,
  }: {
    invalid?: boolean;
    ariaInvalid?: "true" | "false";
    autosize?: boolean;
    rows?: number;
    size?: "sm" | "md";
    class?: string;
  } = $props();
</script>

<form>
  <Input name="title" required aria-label="Title" aria-invalid={ariaInvalid} {invalid} {size} class={className} />
  <Textarea
    name="notes"
    required
    aria-label="Notes"
    aria-invalid={ariaInvalid}
    {invalid}
    {autosize}
    {rows}
    class={className}
  />
  <Select name="branch" required aria-label="Branch" aria-invalid={ariaInvalid} {invalid} {size} class={className}>
    <option>main</option>
  </Select>
</form>
