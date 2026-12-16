<script lang="ts">
  // With `onOpen`, the app opens the text's links itself (attachLinks): no click handler at the document is needed.
  import { attachLinks, type LinkHandlers } from "../core/ui/external-link";
  import { markdown, type MarkdownProps } from "../core/ui/markdown";
  import View from "./View.svelte";

  let { onOpen, ...props }: MarkdownProps & LinkHandlers = $props();
  const node = $derived(markdown(props));
  let el = $state<Element>();
  // the controller reads the handler when a link is clicked, so it is attached once per element
  $effect(() => {
    if (!el) return;
    return attachLinks(el, {
      get onOpen() {
        return onOpen;
      },
    });
  });
</script>

<svelte:element this={node.tag} bind:this={el} {...node.attrs}><View node={node.children} /></svelte:element>
