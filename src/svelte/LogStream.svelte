<script lang="ts">
  import { attachFollow } from "../core/ui/follow";
  import { logStreamClass, logStreamLines, type LogStreamProps } from "../core/ui/log-stream";
  import View from "./View.svelte";

  let { lines, live, class: className }: LogStreamProps = $props();
  let el: HTMLDivElement;

  // Follow new output only while the reader is at the bottom.
  $effect(() => attachFollow(el));
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div bind:this={el} role="log" aria-live="polite" tabindex="0" class={logStreamClass(className)}>
  <View node={logStreamLines({ lines, live })} />
</div>
