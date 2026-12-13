<script lang="ts">
  import type { DialogSide } from "../../src/core/ui/dialog";
  import Dialog from "../../src/svelte/Dialog.svelte";
  let {
    open = false,
    side,
    footer = false,
    onClose = () => {},
    class: className,
  }: { open?: boolean; side?: DialogSide; footer?: boolean; onClose?: () => void; class?: string } = $props();
</script>

{#snippet footerSlot()}<button>Confirm</button>{/snippet}

<Dialog {open} {onClose} title="Sessions" {side} class={className} footer={footer ? footerSlot : undefined}>
  <p>Content</p>
</Dialog>
