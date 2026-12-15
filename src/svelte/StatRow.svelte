<script lang="ts">
  // A row of Stats with hairlines between them at every width: two across when narrow, `columns` across when wide.
  import type { Snippet } from "svelte";
  import type { HTMLAttributes } from "svelte/elements";
  import { STAT_ROW, type StatRowOptions } from "../core/ui/stat-row";

  interface Props extends StatRowOptions, Omit<HTMLAttributes<HTMLDivElement>, "class"> {
    children?: Snippet;
  }
  let { columns, class: className, children, ...rest }: Props = $props();
</script>

<div {...rest} class={STAT_ROW.root(className)}>
  <div data-part="grid" class={STAT_ROW.grid({ columns })}>{@render children?.()}</div>
</div>
