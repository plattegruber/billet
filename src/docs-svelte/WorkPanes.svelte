<script lang="ts">
  // Layout: a chat, a canvas and a queue side by side, each scrolling on its own. Same samples as src/docs/work-demos.tsx.
  import { AppFrame, Pane, Panes, ScrollFollow, StatusLamp } from "@/svelte";
  import { PANES_CHAT, PANES_COLUMNS, PANES_PLAN, PANES_QUEUE, PANES_TEXT } from "../docs/work-samples";
</script>

<AppFrame landmarks={false} scroll={false} class="h-[28rem]">
  {#snippet bar()}
    <StatusLamp status="blocked" label="Waiting" />
    <span class="label truncate text-ink">{PANES_TEXT.title}</span>
  {/snippet}
  <Panes columns={PANES_COLUMNS}>
    <Pane label={PANES_TEXT.chat} scroll={false}>
      <ScrollFollow class="px-3.5 py-2.5">
        {#each PANES_CHAT as m, i (i)}
          <p class="flex flex-col py-1 text-sm leading-5">
            <span class="num text-[11px] text-ink-3">{m.who}</span>
            <span class="text-ink-2">{m.text}</span>
          </p>
        {/each}
      </ScrollFollow>
    </Pane>
    <Pane label={PANES_TEXT.canvas} class="px-3.5 py-2.5">
      <ol class="flex flex-col gap-3">
        {#each PANES_PLAN as step (step.title)}
          <li class="flex flex-col gap-0.5">
            <StatusLamp status={step.status} label={step.title} />
            <span class="pl-[18px] text-sm leading-5 text-ink-2">{step.note}</span>
          </li>
        {/each}
      </ol>
    </Pane>
    <Pane label={PANES_TEXT.queue}>
      <ul>
        {#each PANES_QUEUE as row (row.id)}
          <li class="flex flex-col gap-0.5 border-b border-line px-3.5 py-2">
            <StatusLamp size="sm" status={row.status} label={row.id} class="num text-xs" />
            <span class="text-sm leading-5 text-ink">{row.title}</span>
          </li>
        {/each}
      </ul>
    </Pane>
  </Panes>
</AppFrame>
<p class="border-t border-line px-3.5 py-3 text-sm leading-6 text-ink-2">{PANES_TEXT.note}</p>
