<script lang="ts">
  import { inputGroupControlClass } from "../../src/core/ui/input-group";
  import InputGroup from "../../src/svelte/InputGroup.svelte";
  let { bare = false, invalid, size }: { bare?: boolean; invalid?: boolean; size?: "sm" | "md" } = $props();
</script>

{#snippet start()}<span>$</span>{/snippet}
{#snippet end()}<button type="button">Go</button>{/snippet}

<InputGroup
  id="amount"
  data-testid="group"
  class="max-w-64"
  {invalid}
  {size}
  start={bare ? undefined : start}
  end={bare ? undefined : end}
>
  <input class={inputGroupControlClass()} name="amount" />
</InputGroup>
