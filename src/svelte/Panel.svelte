<script lang="ts">
  import type { Snippet } from "svelte";
  import type { HTMLAttributes } from "svelte/elements";
  import { PANEL, type PanelOptions } from "../core/ui/panel";

  interface Props extends PanelOptions, Omit<HTMLAttributes<HTMLElement>, "title" | "class"> {
    /** Short uppercase heading. */
    title?: string;
    /** Drawing-sheet style reference shown before the title, e.g. "A-02". */
    code?: string;
    /** Right-aligned header slot for buttons, badges or a status lamp. */
    actions?: Snippet;
    /** Bottom-edge slot under a rule: totals, a legend, the panel's own actions. */
    footer?: Snippet;
    /** Heading level of the title, to fit the page outline. Default 3. */
    level?: 2 | 3 | 4 | 5;
    children?: Snippet;
  }
  let {
    title,
    code,
    actions,
    footer,
    flush,
    grain,
    fill,
    scroll,
    level = 3,
    class: className,
    children,
    ...rest
  }: Props = $props();
</script>

<section {...rest} class={PANEL.root({ grain, fill, scroll, footer: !!footer, class: className })}>
  {#each PANEL.ticks as tick}<span aria-hidden="true" class={tick}></span>{/each}
  {#if title || code || actions}
    <header data-part="header" class={PANEL.header}>
      {#if code}<span data-part="code" class={PANEL.code}>{code}</span>{/if}
      {#if title}
        <svelte:element this={`h${level}`} data-part="title" class={PANEL.title}>{title}</svelte:element>
      {/if}
      {#if actions}<div data-part="actions" class={PANEL.actions}>{@render actions()}</div>{/if}
    </header>
  {/if}
  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <div data-part="body" tabindex={scroll ? 0 : undefined} class={PANEL.body({ flush, fill, scroll, footer: !!footer })}>
    {@render children?.()}
  </div>
  {#if footer}<footer data-part="footer" class={PANEL.footer}>{@render footer()}</footer>{/if}
</section>
