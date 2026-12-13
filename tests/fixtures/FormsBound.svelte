<script lang="ts">
  // bind:value on the two data-driven choices: the parent's variable follows the reader, and a reset of the form.
  import RadioGroup from "../../src/svelte/RadioGroup.svelte";
  import Segmented from "../../src/svelte/Segmented.svelte";
  const options = [
    { value: "a", label: "A" },
    { value: "b", label: "B" },
  ];
  let pace = $state<string | undefined>(undefined);
  let range = $state<string | undefined>("a");
</script>

<form>
  <RadioGroup label="Pace" name="pace" {options} bind:value={pace} />
  <Segmented label="Range" name="range" {options} defaultValue="a" bind:value={range} />
</form>
<!-- outside the form: an <output> inside one is itself put back by a reset -->
<output>{pace ?? "none"}/{range}</output>
