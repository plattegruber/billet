<script lang="ts">
  // Components: five stats in rows of three, the short last row left open.
  import { Stat, StatRow } from "@/svelte";
  import { STAT_ROW_SAMPLES, STAT_ROW_TEXT } from "../docs/work-samples";
</script>

<StatRow columns={3}>
  {#each STAT_ROW_SAMPLES as s (s.label)}<Stat {...s} />{/each}
</StatRow>
<p class="border-t border-line px-3.5 py-3 text-sm leading-6 text-ink-2">{STAT_ROW_TEXT.note}</p>
