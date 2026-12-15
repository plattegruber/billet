<script lang="ts">
  // Strict control in Svelte: a function binding, whose setter may refuse the change.
  import Collapsible from "../../src/svelte/Collapsible.svelte";
  let { allow = true, onOpenChange }: { allow?: boolean; onOpenChange?: (open: boolean) => void } = $props();
  let open = $state(false);
</script>

<Collapsible
  title="Split the dispatcher"
  bind:open={
    () => open,
    (next) => {
      if (allow) open = next ?? false;
    }
  }
  {onOpenChange}
>
  <p>Steps</p>
</Collapsible>
<output>{open ? "open" : "closed"}</output>
<button type="button" data-flip onclick={() => (open = !open)}>Flip</button>
