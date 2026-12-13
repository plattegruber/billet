<script lang="ts">
  import Disclosure from "../../src/svelte/Disclosure.svelte";
  let open = $state(false);
</script>

<Disclosure summary="Thinking" bind:open>Body</Disclosure>
<output>{open ? "open" : "closed"}</output>
<button type="button" onclick={() => (open = !open)}>Flip</button>
