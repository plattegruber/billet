<script lang="ts">
  import type { ComponentProps } from "svelte";
  import Checkbox from "../../src/svelte/Checkbox.svelte";
  import Fieldset from "../../src/svelte/Fieldset.svelte";
  let props: Omit<ComponentProps<typeof Fieldset>, "children"> = $props();
</script>

<Fieldset {...props}>
  <Checkbox name="lint">Lint</Checkbox>
  <Checkbox name="test">Test</Checkbox>
</Fieldset>
