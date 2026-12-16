<script lang="ts">
  // Components: what each agent used today. Same samples as src/docs/fold-demos.tsx.
  import { UsageList } from "@/svelte";
  import { FOLD_TEXT, USAGE_COLUMNS, USAGE_ROWS } from "../docs/fold-samples";
</script>

<div class="flex flex-col gap-3">
  <UsageList label="Usage by agent today" columns={USAGE_COLUMNS} rows={USAGE_ROWS} />
  <p class="border-t border-line pt-3 text-sm leading-6 text-ink-2">{FOLD_TEXT.usage}</p>
</div>
