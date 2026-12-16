<script lang="ts">
  // Components: "Needs you", three groups that fold after three items. Same samples as src/docs/fold-demos.tsx.
  import { ItemGroup, StatusLamp } from "@/svelte";
  import { FOLD_TEXT, ITEM_GROUPS, type NeedsYouItem } from "../docs/fold-samples";
</script>

{#snippet row(it: NeedsYouItem)}
  <div class="flex min-w-0 items-baseline gap-2 rounded-sm border border-line bg-surface px-3 py-2">
    <StatusLamp size="sm" status={it.status} label={it.id} class="num shrink-0 text-xs" />
    <span class="min-w-0 flex-1 text-sm leading-5 text-ink">{it.title}</span>
    <span class="num shrink-0 text-xs text-ink-3">{it.age}</span>
  </div>
{/snippet}

<div class="flex flex-col gap-5">
  {#each ITEM_GROUPS as g (g.title)}
    <ItemGroup
      level={4}
      title={g.title}
      count={g.count}
      empty={g.empty}
      items={g.items}
      itemKey={(it) => it.id}
      item={row}
    />
  {/each}
  <p class="border-t border-line pt-3 text-sm leading-6 text-ink-2">{FOLD_TEXT.groups}</p>
</div>
