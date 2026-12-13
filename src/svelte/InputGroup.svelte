<script lang="ts">
  // One frame around a bare control and what is attached to it. The child is your own <input> or <textarea> carrying
  // inputGroupControlClass() from the core, so every native attribute and binding stays yours:
  //
  //   <InputGroup>
  //     {#snippet start()}<Icon name="search" />{/snippet}
  //     <input class={inputGroupControlClass()} type="search" aria-label="Search runs" />
  //   </InputGroup>
  //
  // For a composer pass inputGroupControlClass({ multiline: true }) to a <textarea rows="1"> and add class="items-end"
  // so the button stays on the last line.
  import type { Snippet } from "svelte";
  import type { HTMLAttributes } from "svelte/elements";
  import { INPUT_GROUP, type InputGroupOptions } from "../core/ui/input-group";

  interface Props extends InputGroupOptions, Omit<HTMLAttributes<HTMLDivElement>, "class"> {
    /** Shown before the control: an icon, a prefix. */
    start?: Snippet;
    /** Shown after the control: a unit, a Kbd, a button. */
    end?: Snippet;
    children?: Snippet;
  }
  let { start, end, invalid, size, class: className, children, ...rest }: Props = $props();
</script>

<div {...rest} class={INPUT_GROUP.root({ invalid, size, class: className })}>
  {#if start}<span data-part="addon" class={INPUT_GROUP.addon}>{@render start()}</span>{/if}
  {@render children?.()}
  {#if end}<span data-part="addon" class={INPUT_GROUP.addon}>{@render end()}</span>{/if}
</div>
