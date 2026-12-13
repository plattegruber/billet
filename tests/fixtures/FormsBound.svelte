<script lang="ts">
  // bind:value on the two data-driven choices: the parent's variable follows the reader.
  import RadioGroup from "../../src/svelte/RadioGroup.svelte";
  import Segmented from "../../src/svelte/Segmented.svelte";
  const options = [
    { value: "a", label: "A" },
    { value: "b", label: "B" },
  ];
  let pace = $state<string | undefined>(undefined);
  let range = $state<string | undefined>("a");
</script>

<RadioGroup label="Pace" name="pace" {options} bind:value={pace} />
<Segmented label="Range" name="range" {options} bind:value={range} />
<output>{pace ?? "none"}/{range}</output>
