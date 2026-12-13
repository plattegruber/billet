<script lang="ts">
  // `defaultChecked` on the two toggles: where they start, and what a reset of the form goes back to.
  import Checkbox from "../../src/svelte/Checkbox.svelte";
  import Switch from "../../src/svelte/Switch.svelte";
  let { onChange }: { onChange?: (which: string, checked: boolean) => void } = $props();
  let bound = $state<boolean | undefined>(undefined);
</script>

<form>
  <Checkbox name="lint" defaultChecked onChange={(checked) => onChange?.("lint", checked)}>Lint</Checkbox>
  <Checkbox name="test" bind:checked={bound}>Test</Checkbox>
  <Switch name="live" defaultChecked onChange={(checked) => onChange?.("live", checked)}>Live</Switch>
</form>
<output>{String(bound)}</output>
