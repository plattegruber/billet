<script lang="ts">
  // A labelled set of controls on a native <fieldset>: radios, checkboxes, option cards. The hint or error describes
  // the group; `disabled` disables everything inside. Native attributes pass through.
  import type { Snippet } from "svelte";
  import type { HTMLFieldsetAttributes } from "svelte/elements";
  import { fieldIds, fieldNoteId, joinIds, requiredMark } from "../core/ui/field";
  import { FIELDSET, type FieldsetOptions } from "../core/ui/fieldset";
  import View from "./View.svelte";

  interface Props extends FieldsetOptions, Omit<HTMLFieldsetAttributes, "class" | "disabled"> {
    children?: Snippet;
  }
  let { label, hint, error, required, orientation, class: className, children, ...rest }: Props = $props();
  const id = $props.id();
  const ids = fieldIds(id);
  const note = $derived(fieldNoteId(ids, { hasHint: !!hint, hasError: !!error }));
</script>

<fieldset {...rest} aria-describedby={joinIds(rest["aria-describedby"], note)} class={FIELDSET.root(className)}>
  <legend data-part="label" class={FIELDSET.legend}>
    {label}{#if required}<View node={requiredMark()} />{/if}
  </legend>
  <div data-part="body" class={FIELDSET.body(orientation)}>{@render children?.()}</div>
  {#if error}
    <p id={ids.error} role="alert" data-part="error" class={FIELDSET.error}>{error}</p>
  {:else if hint}
    <p id={ids.hint} data-part="hint" class={FIELDSET.hint}>{hint}</p>
  {/if}
</fieldset>
