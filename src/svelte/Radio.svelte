<script lang="ts">
  // One native radio with a drawn mark. Everything a radio takes (name, value, checked, onchange, required …) is
  // passed through to the input; radios sharing a `name` are one group. For a labelled set built from data use
  // RadioGroup.
  import type { Snippet } from "svelte";
  import type { HTMLInputAttributes } from "svelte/elements";
  import { RADIO } from "../core/ui/radio";

  interface Props extends Omit<HTMLInputAttributes, "class" | "type" | "children"> {
    class?: string;
    children?: Snippet;
  }
  let { class: className, children, ...rest }: Props = $props();
</script>

<label class={RADIO.root(className)}>
  <input {...rest} type="radio" class={RADIO.input} />
  <span class={RADIO.box}><span class={RADIO.dot}></span></span>
  {@render children?.()}
</label>
