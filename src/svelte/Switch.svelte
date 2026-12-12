<script lang="ts">
  import type { Snippet } from "svelte";
  import { SWITCH } from "../core/ui/switch";

  interface Props {
    checked?: boolean;
    onChange?: (checked: boolean) => void;
    disabled?: boolean;
    class?: string;
    children?: Snippet;
  }
  let { checked = $bindable(false), onChange, disabled, class: className, children }: Props = $props();
</script>

<label class={SWITCH.root(className)}>
  <input
    type="checkbox"
    role="switch"
    class={SWITCH.input}
    bind:checked
    {disabled}
    onchange={() => onChange?.(checked)}
  />
  <span class={SWITCH.track}><span class={SWITCH.handle}></span></span>
  {@render children?.()}
</label>
