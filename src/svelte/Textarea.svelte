<script lang="ts">
  import type { HTMLTextareaAttributes } from "svelte/elements";
  import { textareaClass, type InputOptions } from "../core/ui/field";

  let {
    invalid,
    class: className,
    value = $bindable(),
    ...rest
  }: Omit<InputOptions, "size"> & Omit<HTMLTextareaAttributes, "class"> = $props();
</script>

<textarea {...rest} bind:value aria-invalid={invalid || undefined} class={textareaClass({ invalid, class: className })}
></textarea>
