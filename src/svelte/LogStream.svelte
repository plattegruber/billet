<script lang="ts">
  import { isPinnedToBottom, logStreamClass, logStreamLines, type LogStreamProps } from "../core/ui/log-stream";
  import View from "./View.svelte";

  let { lines, live, class: className }: LogStreamProps = $props();
  let el: HTMLDivElement;
  let pinned = true;

  // Follow new output only while the reader is at the bottom.
  $effect(() => {
    void lines;
    if (pinned) el.scrollTop = el.scrollHeight;
  });
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div
  bind:this={el}
  role="log"
  aria-live="polite"
  tabindex="0"
  class={logStreamClass(className)}
  onscroll={() => (pinned = isPinnedToBottom(el))}
>
  <View node={logStreamLines({ lines, live })} />
</div>
