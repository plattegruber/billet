<script lang="ts">
  import Disclosure from "../../src/svelte/Disclosure.svelte";
  let { open, onToggle, onCopy }: { open?: boolean; onToggle?: (open: boolean) => void; onCopy?: () => void } =
    $props();
</script>

{#snippet summary()}Ran 3 commands <button type="button" onclick={onCopy}>Copy</button> <a href="#log">log</a>{/snippet}
<Disclosure {summary} {open} {onToggle}>Body</Disclosure>
