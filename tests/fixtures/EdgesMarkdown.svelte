<script lang="ts">
  // Markdown beside a link of the page's own, so a test can tell what the controller takes from what it leaves.
  import Markdown from "../../src/svelte/Markdown.svelte";
  let {
    text,
    inline,
    schemes,
    onOpen,
  }: { text: string; inline?: boolean; schemes?: string[]; onOpen?: (href: string) => void } = $props();
</script>

<Markdown {text} {inline} {schemes} {onOpen} />
<a href="https://example.com/outside" data-outside="">Outside</a>
