<script lang="ts">
  import type { Snippet } from "svelte";
  import { FIELD } from "../core/ui/field";

  interface Props {
    label: string;
    /** Helper text under the control. */
    hint?: string;
    /** Validation message; replaces the hint and is announced. Also set `invalid` on the control. */
    error?: string;
    class?: string;
    /** One control. The label wraps it, so no `id` wiring is needed. */
    children?: Snippet;
  }
  let { label, hint, error, class: className, children }: Props = $props();
</script>

<label class={FIELD.root(className)}>
  <span data-part="label" class={FIELD.label}>{label}</span>
  {@render children?.()}
  {#if error}
    <span role="alert" data-part="error" class={FIELD.error}>{error}</span>
  {:else if hint}
    <span data-part="hint" class={FIELD.hint}>{hint}</span>
  {/if}
</label>
