<script lang="ts">
  // Components: a queue of four cards in which only the first that waits holds the primary action.
  import { attentionPrimary } from "@/core";
  import { AttentionCard, Badge, Button, ExternalLink } from "@/svelte";
  import { ATTENTION_QUEUE, ATTENTION_TEXT } from "../docs/work-samples";

  let queue = $state.raw(ATTENTION_QUEUE);
  const lead = $derived(attentionPrimary(queue));
  const settle = (id: string) => (queue = queue.filter((item) => item.id !== id));
</script>

<div class="flex flex-col gap-3">
  <ul class="flex flex-col gap-2">
    {#each queue as item, i (item.id)}
      <li>
        <!-- a body only where there is one: a card without it has no toggle -->
        {#snippet evidence()}
          <ul class="num flex flex-col gap-0.5 text-xs leading-5 text-ink-2">
            {#each item.body ?? [] as line (line)}<li>{line}</li>{/each}
            <li class="pt-1.5"><ExternalLink href={item.href}>{ATTENTION_TEXT.open}</ExternalLink></li>
          </ul>
        {/snippet}
        <AttentionCard
          level={4}
          status={item.status}
          title={item.title}
          detail={item.detail}
          primary={i === lead}
          children={item.body ? evidence : undefined}
        >
          {#snippet badges()}
            {#each item.badges as b (b)}<Badge>{b}</Badge>{/each}
          {/snippet}
          {#snippet actions(variant)}
            <Button size="sm" {variant} onclick={() => settle(item.id)}>{item.action}</Button>
            <Button size="sm" variant="ghost" onclick={() => settle(item.id)}>{item.other}</Button>
          {/snippet}
        </AttentionCard>
      </li>
    {/each}
  </ul>
  <div class="flex flex-wrap items-center gap-3 border-t border-line pt-3">
    <p class="min-w-0 flex-1 text-sm leading-6 text-ink-2">{ATTENTION_TEXT.note}</p>
    <Button size="sm" disabled={queue.length === ATTENTION_QUEUE.length} onclick={() => (queue = ATTENTION_QUEUE)}>
      Put them back
    </Button>
  </div>
</div>
