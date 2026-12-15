<script lang="ts">
  // Forms: a searchable list of 70 model ids, on a native datalist.
  import { Field, Input } from "@/svelte";
  import { MODEL_IDS, SUGGEST_TEXT } from "../docs/work-samples";

  let model = $state(SUGGEST_TEXT.value);
  // checked when the reader leaves the field, not at every key: "gem" is on its way to a model id
  let checked = $state(SUGGEST_TEXT.value);
  const unknown = $derived(checked.trim() !== "" && !MODEL_IDS.includes(checked.trim()));
</script>

<Field label={SUGGEST_TEXT.label} hint={SUGGEST_TEXT.hint} error={unknown ? SUGGEST_TEXT.error : undefined}>
  <Input
    class="num"
    spellcheck={false}
    autocomplete="off"
    placeholder={SUGGEST_TEXT.placeholder}
    suggestions={MODEL_IDS}
    invalid={unknown}
    bind:value={model}
    onblur={() => (checked = model)}
  />
</Field>
