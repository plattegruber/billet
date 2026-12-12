<script lang="ts">
  import type { Snippet } from "svelte";
  import { PANEL } from "../core/ui/panel";

  interface Props {
    /** Short uppercase heading. */
    title?: string;
    /** Drawing-sheet style reference shown before the title, e.g. "A-02". */
    code?: string;
    /** Right-aligned header slot for buttons, badges or a status lamp. */
    actions?: Snippet;
    /** Remove body padding (for tables, logs and full-bleed charts). */
    flush?: boolean;
    /** Adds paper grain to the surface. */
    grain?: boolean;
    class?: string;
    children?: Snippet;
  }
  let { title, code, actions, flush, grain, class: className, children }: Props = $props();
</script>

<section class={PANEL.root(grain, className)}>
  {#each PANEL.ticks as tick}<span aria-hidden="true" class={tick}></span>{/each}
  {#if title || actions}
    <header class={PANEL.header}>
      {#if code}<span class={PANEL.code}>{code}</span>{/if}
      <h3 class={PANEL.title}>{title}</h3>
      <div class={PANEL.actions}>{@render actions?.()}</div>
    </header>
  {/if}
  <div class={PANEL.body(flush)}>{@render children?.()}</div>
</section>
