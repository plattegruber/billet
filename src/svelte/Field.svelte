<script lang="ts">
  // A labelled form row: label, one control, then a hint or an error. The message describes the control, it is not
  // part of its name. A single Checkbox or Switch has its own label and does not need a Field; put a set of them,
  // or of radios, in a Fieldset.
  import type { Snippet } from "svelte";
  import { FIELD, fieldIds, requiredMark, wireField, type FieldOptions } from "../core/ui/field";
  import View from "./View.svelte";

  interface Props extends FieldOptions {
    /** One control. It is found and wired to the label and the message for you, so it needs no `id`. */
    children?: Snippet;
  }
  let { label, hint, error, required, class: className, children }: Props = $props();
  const id = $props.id();
  const ids = fieldIds(id);
  const hasHint = $derived(!!hint);
  const hasError = $derived(!!error);
  let root: HTMLDivElement;
  $effect(() => wireField(root, ids, { hasHint, hasError }));
</script>

<div bind:this={root} class={FIELD.root(className)}>
  <label for={ids.control} data-part="label" class={FIELD.label}>
    {label}{#if required}<View node={requiredMark()} />{/if}
  </label>
  {@render children?.()}
  {#if error}
    <p id={ids.error} role="alert" data-part="error" class={FIELD.error}>{error}</p>
  {:else if hint}
    <p id={ids.hint} data-part="hint" class={FIELD.hint}>{hint}</p>
  {/if}
</div>
