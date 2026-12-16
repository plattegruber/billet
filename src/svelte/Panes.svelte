<script lang="ts">
  // Regions side by side that each scroll on their own, in a parent that gives them a height (an AppFrame with
  // scroll={false}, a Panel with fill). Put Panes in it. In a box narrower than 48rem they stack and scroll as one.
  import type { Snippet } from "svelte";
  import type { HTMLAttributes } from "svelte/elements";
  import { attachPanes, PANES, type PanesOptions } from "../core/ui/panes";
  import { styleToString } from "../core/vnode";

  interface Props extends PanesOptions, Omit<HTMLAttributes<HTMLDivElement>, "class"> {
    children?: Snippet;
  }
  let { columns, class: className, style, children, ...rest }: Props = $props();
  let grid: HTMLDivElement;
  // a collapsed pane's track leaves the grid
  $effect(() => attachPanes(grid, columns));
</script>

<div
  {...rest}
  style={[styleToString(PANES.style(columns)), style].filter(Boolean).join("; ") || undefined}
  class={PANES.root(className)}
>
  <div bind:this={grid} data-part="grid" class={PANES.grid(columns)}>{@render children?.()}</div>
</div>
