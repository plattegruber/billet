<script lang="ts">
  // Components: a command and an id to copy. Same samples as src/docs/fold-demos.tsx.
  import { CopyButton } from "@/svelte";
  import { COPY_SAMPLES, FOLD_TEXT } from "../docs/fold-samples";
</script>

<div class="flex flex-col gap-3">
  <div class="flex min-w-0 items-center gap-2 rounded-sm border border-line bg-sunk py-1 pr-1 pl-3">
    <code class="num min-w-0 flex-1 truncate text-xs text-ink">{COPY_SAMPLES.command}</code>
    <CopyButton size="sm" text={COPY_SAMPLES.command} />
  </div>
  <div class="flex min-w-0 items-center gap-2">
    <span class="num min-w-0 flex-1 truncate text-xs text-ink-2">{COPY_SAMPLES.id}</span>
    <CopyButton size="icon-sm" variant="ghost" label="Copy the id" text={COPY_SAMPLES.id} />
  </div>
  <p class="border-t border-line pt-3 text-sm leading-6 text-ink-2">{FOLD_TEXT.copy}</p>
</div>
