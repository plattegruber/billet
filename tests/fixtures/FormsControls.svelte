<script lang="ts">
  import Input from "../../src/svelte/Input.svelte";
  import Select from "../../src/svelte/Select.svelte";
  import Textarea from "../../src/svelte/Textarea.svelte";
  let { invalid, ariaInvalid, autosize }: { invalid?: boolean; ariaInvalid?: "true" | "false"; autosize?: boolean } =
    $props();
</script>

<form>
  <Input name="title" required aria-label="Title" aria-invalid={ariaInvalid} {invalid} />
  <Textarea name="notes" required aria-label="Notes" aria-invalid={ariaInvalid} {invalid} {autosize} />
  <Select name="branch" required aria-label="Branch" aria-invalid={ariaInvalid} {invalid}>
    <option>main</option>
  </Select>
</form>
