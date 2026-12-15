<script lang="ts">
  // Components: to-dos whose actions stay in the header row; the second one is controlled (bound).
  import { Button, Collapsible } from "@/svelte";
  import { TODO_ITEMS, TODO_TEXT } from "../docs/work-samples";

  let open = $state(false);
  let last = $state("");
  const [first, second] = TODO_ITEMS;
</script>

{#snippet actions(title: string)}
  <Button size="sm" onclick={() => (last = `${TODO_TEXT.chat}: ${title}`)}>{TODO_TEXT.chat}</Button>
  <Button size="sm" variant="ghost" onclick={() => (last = `${TODO_TEXT.done}: ${title}`)}>{TODO_TEXT.done}</Button>
{/snippet}
{#snippet firstActions()}{@render actions(first.title)}{/snippet}
{#snippet secondActions()}{@render actions(second.title)}{/snippet}

<div class="flex flex-col gap-3">
  <Collapsible level={4} title={first.title} actions={firstActions} defaultOpen>
    <ol class="list-decimal pl-4 text-sm leading-6 text-ink-2">
      {#each first.steps as s (s)}<li>{s}</li>{/each}
    </ol>
  </Collapsible>
  <Collapsible level={4} title={second.title} actions={secondActions} bind:open>
    <ol class="list-decimal pl-4 text-sm leading-6 text-ink-2">
      {#each second.steps as s (s)}<li>{s}</li>{/each}
    </ol>
  </Collapsible>
  <p class="border-t border-line pt-3 text-sm leading-6 text-ink-2">
    {TODO_TEXT.note} The second is controlled: <span class="num text-ink">open={String(open)}</span>
    {#if last}
      · <span class="num text-ink">{last}</span>
    {/if}
  </p>
</div>
