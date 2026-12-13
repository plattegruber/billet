<script lang="ts">
  // A segmented control: one choice from two to five short options, as joined cells. Native radios underneath, so
  // the arrow keys and the form value are the browser's own. Bind or pass `value` to control it.
  import type { HTMLFieldsetAttributes } from "svelte/elements";
  import { SEGMENTED, type SegmentedOptions } from "../core/ui/segmented";

  interface Props
    extends SegmentedOptions, Omit<HTMLFieldsetAttributes, "class" | "name" | "disabled" | "onchange" | "children"> {
    /** Called with the value of the cell the reader chose. */
    onChange?: (value: string) => void;
  }
  let {
    label,
    name,
    options,
    value = $bindable(),
    defaultValue,
    onChange,
    size,
    class: className,
    ...rest
  }: Props = $props();
  const current = $derived(value ?? defaultValue);
</script>

<fieldset {...rest} class={SEGMENTED.root(className)}>
  <legend class={SEGMENTED.legend}>{label}</legend>
  {#each options as o (o.value)}
    <label class={SEGMENTED.item(size)}>
      <input
        type="radio"
        {name}
        value={o.value}
        disabled={o.disabled}
        checked={current === o.value}
        onchange={() => {
          value = o.value;
          onChange?.(o.value);
        }}
        class={SEGMENTED.input}
      />
      {o.label}
    </label>
  {/each}
</fieldset>
