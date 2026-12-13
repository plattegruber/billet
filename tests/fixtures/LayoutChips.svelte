<script lang="ts">
  import Badge from "../../src/svelte/Badge.svelte";
  import Kbd from "../../src/svelte/Kbd.svelte";
  import Texture from "../../src/svelte/Texture.svelte";
  let { onclick }: { onclick?: () => void } = $props();
</script>

<Badge id="badge" title="Model" data-kind="model" tone="info" {onclick}>opus</Badge>
<Kbd id="kbd" aria-label="Enter" class="ml-2">↵</Kbd>
<Texture id="texture" kind="dots" data-swatch="waiting" class="h-4" />
