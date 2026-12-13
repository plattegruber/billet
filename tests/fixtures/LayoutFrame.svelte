<script lang="ts">
  import type { FrameSide } from "../../src/core/ui/frame";
  import AppFrame from "../../src/svelte/AppFrame.svelte";
  let {
    bar = false,
    aside = false,
    dock = false,
    side,
    scroll,
    landmarks,
    class: className,
  }: {
    bar?: boolean;
    aside?: boolean;
    dock?: boolean;
    side?: FrameSide;
    scroll?: boolean;
    landmarks?: boolean;
    class?: string;
  } = $props();
</script>

{#snippet barSlot()}<span>Line 1</span>{/snippet}
{#snippet asideSlot()}<nav aria-label="Sessions">Sessions</nav>{/snippet}
{#snippet dockSlot()}<textarea aria-label="Message"></textarea>{/snippet}

<AppFrame
  id="app"
  class={className}
  bar={bar ? barSlot : undefined}
  aside={aside ? asideSlot : undefined}
  dock={dock ? dockSlot : undefined}
  {side}
  {scroll}
  {landmarks}
>
  <p>Transcript</p>
</AppFrame>
