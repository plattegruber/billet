<script lang="ts">
  // A native <textarea>. With `autosize` it starts one line tall and grows with its text.
  import type { HTMLTextareaAttributes } from "svelte/elements";
  import { textareaClass, type TextareaOptions } from "../core/ui/field";

  let {
    invalid,
    autosize,
    class: className,
    value = $bindable(),
    ...rest
  }: TextareaOptions & Omit<HTMLTextareaAttributes, "class"> = $props();
</script>

<textarea
  rows={autosize ? 1 : undefined}
  {...rest}
  bind:value
  aria-invalid={invalid ? true : rest["aria-invalid"]}
  class={textareaClass({ invalid, autosize, class: className })}></textarea>
