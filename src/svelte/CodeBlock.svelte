<script lang="ts">
  import { attachCopy, codeBlock, type CodeBlockProps } from "../core/ui/code-block";
  import View from "./View.svelte";

  // `onCopy` is called with the text after the copy button put it on the clipboard.
  let { onCopy, ...props }: CodeBlockProps & { onCopy?: (text: string) => void } = $props();
  let el: HTMLDivElement;
  $effect(() => attachCopy(el, { onCopy: (text) => onCopy?.(text) }));
</script>

<div bind:this={el} class="contents"><View node={codeBlock(props)} /></div>
