<script lang="ts">
  // A full-height app layout in which one region scrolls: bar on top, optional aside, content above a pinned dock.
  import type { Snippet } from "svelte";
  import type { HTMLAttributes } from "svelte/elements";
  import { FRAME, type FrameSide } from "../core/ui/frame";

  interface Props extends Omit<HTMLAttributes<HTMLDivElement>, "class"> {
    /** Top bar: the title, a status lamp, a menu. */
    bar?: Snippet;
    /** Side column, shown from `md:` up (a session list). On a phone put the same content in a `Dialog` sheet. */
    aside?: Snippet;
    /** Which edge the aside sits on. Default "left". */
    side?: FrameSide;
    /** Pinned under the content: a composer, a save bar. */
    dock?: Snippet;
    /** The content region scrolls. Default true; false when the child brings its own scroller (a `ScrollFollow`) and should fill the region. */
    scroll?: boolean;
    /** Draw the bar, the aside and the main column as page landmarks. Default true; false for a frame shown inside another page. */
    landmarks?: boolean;
    class?: string;
    children?: Snippet;
  }
  let {
    bar,
    aside,
    side,
    dock,
    scroll = true,
    landmarks = true,
    class: className,
    children,
    ...rest
  }: Props = $props();
</script>

<div {...rest} class={FRAME.root(className)}>
  {#if bar}
    <svelte:element this={landmarks ? "header" : "div"} data-part="bar" class={FRAME.bar}>
      {@render bar()}
    </svelte:element>
  {/if}
  <div class={FRAME.body}>
    {#if aside}
      <svelte:element this={landmarks ? "aside" : "div"} data-part="aside" class={FRAME.aside(side)}>
        {@render aside()}
      </svelte:element>
    {/if}
    <svelte:element this={landmarks ? "main" : "div"} data-part="main" class={FRAME.main}>
      <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
      <div data-part="content" tabindex={scroll ? 0 : undefined} class={scroll ? FRAME.scroll : FRAME.fill}>
        {@render children?.()}
      </div>
      {#if dock}<div data-part="dock" class={FRAME.dock}>{@render dock()}</div>{/if}
    </svelte:element>
  </div>
</div>
