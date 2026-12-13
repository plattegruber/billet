<script lang="ts">
  import type { HTMLAttributes } from "svelte/elements";
  import Panel from "../../src/svelte/Panel.svelte";
  let {
    actions = false,
    footer = false,
    ...rest
  }: Omit<HTMLAttributes<HTMLElement>, "class"> & {
    title?: string;
    code?: string;
    actions?: boolean;
    footer?: boolean;
    flush?: boolean;
    fill?: boolean;
    scroll?: boolean;
    level?: 2 | 3 | 4 | 5;
    class?: string;
  } = $props();
</script>

{#snippet actionsSlot()}<button>Rerun</button>{/snippet}
{#snippet footerSlot()}<span>3 of 12</span>{/snippet}

<Panel {...rest} actions={actions ? actionsSlot : undefined} footer={footer ? footerSlot : undefined}>
  <p>Body</p>
</Panel>
