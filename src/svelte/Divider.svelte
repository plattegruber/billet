<script lang="ts">
  import type { HTMLAttributes } from "svelte/elements";
  import { DIVIDER, dividerClass, type DividerOptions } from "../core/ui/divider";

  // `label` is a caption in the middle of the rule ("Today"). Without one it is a plain <hr>.
  let {
    label,
    class: className,
    ...rest
  }: DividerOptions & Omit<HTMLAttributes<HTMLElement>, "class" | "children"> & { label?: string } = $props();
</script>

{#if label}
  <div role="separator" aria-label={label} {...rest} class={DIVIDER.root(className)}>
    <span data-part="label" aria-hidden="true" class={DIVIDER.label}>{label}</span>
  </div>
{:else}
  <hr {...rest} class={dividerClass({ class: className })} />
{/if}
