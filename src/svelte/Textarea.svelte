<script lang="ts">
  // A native <textarea>. With `autosize` it starts one line tall and grows with its text.
  import type { HTMLTextareaAttributes } from "svelte/elements";
  import { textareaClass, type TextareaOptions } from "../core/ui/field";

  let {
    invalid,
    autosize,
    rows,
    class: className,
    value = $bindable(),
    ...rest
  }: TextareaOptions & Omit<HTMLTextareaAttributes, "class"> = $props();
</script>

<!-- One row is where an autosize text area starts; a `rows` passed on as `undefined` must not undo that. -->
<textarea
  {...rest}
  rows={rows ?? (autosize ? 1 : undefined)}
  bind:value
  aria-invalid={invalid ? true : rest["aria-invalid"]}
  class={textareaClass({ invalid, autosize, class: className })}></textarea>
