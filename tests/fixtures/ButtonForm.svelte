<script lang="ts">
  import Button from "../../src/svelte/Button.svelte";
  let {
    pending = false,
    disabled = false,
    onsubmit,
  }: { pending?: boolean; disabled?: boolean; onsubmit: () => void } = $props();
</script>

<form
  onsubmit={(e) => {
    e.preventDefault();
    onsubmit();
  }}
>
  <Button type="submit" {pending} {disabled}>Save</Button>
</form>
