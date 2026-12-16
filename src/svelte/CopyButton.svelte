<script lang="ts">
  // A button that copies `text` and then says so: "Copied" with the `done` glyph for about two seconds, or "Copy
  // failed" with the `failed` glyph until the next press. A polite live region announces either.
  import type { HTMLButtonAttributes } from "svelte/elements";
  import { buttonClass } from "../core/ui/button";
  import {
    copyAnnouncement,
    copyButtonContent,
    copyWords,
    createCopy,
    type CopyButtonOptions,
    type CopyState,
  } from "../core/ui/copy-button";
  import View from "./View.svelte";

  let {
    text,
    label,
    variant,
    size,
    class: className,
    onclick,
    ...rest
  }: CopyButtonOptions & Omit<HTMLButtonAttributes, "class" | "children"> = $props();
  let state = $state<CopyState>("idle");
  const copier = createCopy((next) => (state = next));
  $effect(() => copier.dispose);
  const iconOnly = $derived(size === "icon" || size === "icon-sm");
</script>

<button
  type="button"
  aria-label={iconOnly ? copyWords(state, label) : undefined}
  {...rest}
  onclick={(e) => {
    onclick?.(e);
    if (!e.defaultPrevented) void copier.copy(text);
  }}
  class={buttonClass({ variant, size, class: className })}
>
  <View node={copyButtonContent({ state, label, iconOnly })} />
</button>
<span aria-live="polite" class="sr-only">{copyAnnouncement(state)}</span>
