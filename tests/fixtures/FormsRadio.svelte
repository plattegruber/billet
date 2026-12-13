<script lang="ts">
  import Radio from "../../src/svelte/Radio.svelte";
  let { onchange }: { onchange?: (e: Event) => void } = $props();
</script>

<form>
  <Radio name="env" value="staging" defaultChecked required aria-describedby="why" {onchange}>Staging</Radio>
  <Radio name="env" value="prod" class="gap-3">Production</Radio>
</form>
