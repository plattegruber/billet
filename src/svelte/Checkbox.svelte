<script lang="ts">
  import type { Snippet } from "svelte";
  import type { HTMLInputAttributes } from "svelte/elements";
  import { CHECKBOX } from "../core/ui/field";

  // Everything a native checkbox takes (name, value, required, aria-describedby …) is passed through to the input.
  interface Props extends Omit<HTMLInputAttributes, "class" | "type" | "checked" | "children" | "onchange"> {
    checked?: boolean;
    onChange?: (checked: boolean) => void;
    class?: string;
    children?: Snippet;
  }
  let { checked = $bindable(false), onChange, class: className, children, ...rest }: Props = $props();
</script>

<label class={CHECKBOX.root(className)}>
  <input {...rest} type="checkbox" class={CHECKBOX.input} bind:checked onchange={() => onChange?.(checked)} />
  <span class={CHECKBOX.box}>
    <svg viewBox="0 0 12 12" aria-hidden="true" class="size-3">
      <path d={CHECKBOX.markPath} fill="none" stroke="currentColor" stroke-width="2" />
    </svg>
  </span>
  {@render children?.()}
</label>
