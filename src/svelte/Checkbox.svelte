<script lang="ts">
  import type { Snippet } from "svelte";
  import { CHECKBOX } from "../core/ui/field";

  interface Props {
    checked?: boolean;
    onChange?: (checked: boolean) => void;
    disabled?: boolean;
    class?: string;
    children?: Snippet;
  }
  let { checked = $bindable(false), onChange, disabled, class: className, children }: Props = $props();
</script>

<label class={CHECKBOX.root(className)}>
  <input type="checkbox" class={CHECKBOX.input} bind:checked {disabled} onchange={() => onChange?.(checked)} />
  <span class={CHECKBOX.box}>
    <svg viewBox="0 0 12 12" aria-hidden="true" class="size-3">
      <path d={CHECKBOX.markPath} fill="none" stroke="currentColor" stroke-width="2" />
    </svg>
  </span>
  {@render children?.()}
</label>
