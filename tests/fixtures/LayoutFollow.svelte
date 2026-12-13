<script lang="ts">
  import ScrollFollow from "../../src/svelte/ScrollFollow.svelte";
  let {
    messages = [],
    label,
    onPinnedChange,
    threshold,
    onElement,
  }: {
    messages?: string[];
    label?: string;
    onPinnedChange?: (pinned: boolean) => void;
    threshold?: number;
    onElement?: (el: HTMLDivElement | undefined) => void;
  } = $props();
  let element = $state<HTMLDivElement>();
  $effect(() => onElement?.(element));
</script>

<ScrollFollow {label} {onPinnedChange} {threshold} bind:element class="h-40" id="transcript" data-kind="feed">
  {#each messages as m, i (i)}<p>{m}</p>{/each}
</ScrollFollow>
