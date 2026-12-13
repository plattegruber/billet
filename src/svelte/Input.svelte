<script lang="ts">
  import type { HTMLInputAttributes } from "svelte/elements";
  import { inputClass, type InputOptions } from "../core/ui/field";

  let {
    invalid,
    size,
    class: className,
    value = $bindable(),
    ...rest
  }: InputOptions & Omit<HTMLInputAttributes, "class" | "size"> = $props();
</script>

<input
  {...rest}
  bind:value
  aria-invalid={invalid ? true : rest["aria-invalid"]}
  class={inputClass({ invalid, size, class: className })}
/>
