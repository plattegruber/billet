<script lang="ts">
  // Layout: the chat and queue panes collapse, and the canvas takes the room. Same samples as src/docs/fold-demos.tsx.
  import { paneToggle } from "@/core";
  import { AppFrame, Button, Pane, Panes, ScrollFollow, StatusLamp } from "@/svelte";
  import { FOLD_TEXT } from "../docs/fold-samples";
  import { PANES_CHAT, PANES_COLUMNS, PANES_PLAN, PANES_QUEUE, PANES_TEXT } from "../docs/work-samples";

  let hidden = $state(false);
</script>

<AppFrame landmarks={false} scroll={false} class="h-[24rem]">
  {#snippet bar()}
    <span class="label min-w-0 flex-1 truncate text-ink">{PANES_TEXT.title}</span>
    <Button
      size="sm"
      variant="ghost"
      {...paneToggle({ controls: ["fold-chat", "fold-queue"], collapsed: hidden })}
      onclick={() => (hidden = !hidden)}
    >
      {hidden ? FOLD_TEXT.show : FOLD_TEXT.hide}
    </Button>
  {/snippet}
  <Panes columns={PANES_COLUMNS}>
    <Pane id="fold-chat" label={FOLD_TEXT.chat} scroll={false} collapsed={hidden}>
      <ScrollFollow class="px-3.5 py-2.5">
        {#each PANES_CHAT as m, i (i)}
          <p class="flex flex-col py-1 text-sm leading-5">
            <span class="num text-[11px] text-ink-3">{m.who}</span>
            <span class="text-ink-2">{m.text}</span>
          </p>
        {/each}
      </ScrollFollow>
    </Pane>
    <Pane label={FOLD_TEXT.canvas} class="px-3.5 py-2.5">
      <ol class="flex flex-col gap-3">
        {#each PANES_PLAN as step (step.title)}
          <li class="flex flex-col gap-0.5">
            <StatusLamp status={step.status} label={step.title} />
            <span class="pl-[18px] text-sm leading-5 text-ink-2">{step.note}</span>
          </li>
        {/each}
      </ol>
    </Pane>
    <Pane id="fold-queue" label={FOLD_TEXT.queue} collapsed={hidden}>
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
<p class="border-t border-line px-3.5 py-3 text-sm leading-6 text-ink-2">{FOLD_TEXT.panes}</p>
