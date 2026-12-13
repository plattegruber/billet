<script lang="ts">
  import Checkbox from "../../src/svelte/Checkbox.svelte";
  import Switch from "../../src/svelte/Switch.svelte";
  let { onChange }: { onChange?: (which: string, checked: boolean) => void } = $props();
</script>

<Checkbox name="review" onChange={(checked) => onChange?.("review", checked)}>Review</Checkbox>
<Switch name="live" checked onChange={(checked) => onChange?.("live", checked)}>Live</Switch>
