<script lang="ts">
  // Layout: the same samples, copy and order as the React docs (src/docs/kit-sections.tsx), through the Svelte shell.
  import { INPUT_GROUP, scrollToEnd, type Status } from "@/core";
  import {
    AppFrame,
    Button,
    Dialog,
    Icon,
    IdentityPlate,
    InputGroup,
    Kbd,
    KeyValues,
    Menu,
    Panel,
    ScrollFollow,
    StatusLamp,
    Switch,
    Tab,
    TabList,
    TabPanel,
    Tabs,
  } from "@/svelte";
  import {
    COST_ITEMS,
    COST_TOTAL,
    FRAME_SESSION,
    FRAME_SESSIONS,
    FRAME_TEXT,
    MODE_DEFAULT,
    QUEUE_FOOTER,
    QUEUE_ROWS,
    RUN_FACTS,
    RUN_TABS,
    SHEET_TEXT,
    TRANSCRIPT_LIMIT,
    TRANSCRIPT_MORE,
    TRANSCRIPT_START,
    TRANSCRIPT_TICK_MS,
    modeItems,
    modeLabel,
    type SessionSample,
  } from "../docs/kit-samples";
  import Section from "./Section.svelte";
  import WorkPanes from "./WorkPanes.svelte";
  import FoldPanes from "./FoldPanes.svelte";

  let { code }: { code: string } = $props();

  // The transcript grows only while "Stream" is on: nothing here moves unless something is working.
  let streaming = $state(false);
  let pinned = $state(true);
  let note = $state("");
  let scroller = $state<HTMLDivElement>();
  let lines = $state.raw(TRANSCRIPT_START.map((text, i) => ({ n: i + 1, text })));
  // every line gets the next number, so a row keeps its key when older rows are dropped
  function append(text: (n: number) => string) {
    const n = lines[lines.length - 1].n + 1;
    lines = [...lines, { n, text: text(n) }].slice(-TRANSCRIPT_LIMIT);
  }
  $effect(() => {
    if (!streaming) return;
    const timer = setInterval(() => append((n) => TRANSCRIPT_MORE[n % TRANSCRIPT_MORE.length]), TRANSCRIPT_TICK_MS);
    return () => clearInterval(timer);
  });
  function toLatest() {
    if (!scroller) return;
    scrollToEnd(scroller, { smooth: true });
    // the button leaves once the reader is back at the end, so focus goes to the region it acted on
    scroller.focus();
  }
  // The open run is the one this transcript belongs to: it is running only while the transcript streams.
  const sessionStatus = (s: SessionSample): Status => (s.id === FRAME_SESSION && !streaming ? "idle" : s.status);

  let sheet = $state<"right" | "bottom">();
  let mode = $state(MODE_DEFAULT);
  let last = $state("");
  const close = () => (sheet = undefined);
</script>

<Section
  id="layout"
  {code}
  title="Layout"
  lede="The frame around the work: one region scrolls and the rest stays put. Sheets, menus and tabs keep working when the space runs out."
>
  <div class="grid gap-4 md:grid-cols-2">
    <Panel code="LY-01" title="App frame · Scroll follow" flush class="md:col-span-2">
      <AppFrame landmarks={false} scroll={false} class="h-96">
        {#snippet bar()}
          <IdentityPlate size="sm" name={FRAME_TEXT.title} active={streaming} />
          <span class="label text-ink">{FRAME_TEXT.title}</span>
          <StatusLamp status={streaming ? "running" : "idle"} label={streaming ? "Streaming" : "Paused"} />
          <Switch class="ml-auto" bind:checked={streaming}><span class="label">{FRAME_TEXT.stream}</span></Switch>
        {/snippet}
        {#snippet aside()}
          <ul aria-label="Runs">
            {#each FRAME_SESSIONS as s (s.id)}
              <li
                aria-current={s.id === FRAME_SESSION ? "true" : undefined}
                class="flex flex-col gap-1 border-b border-line px-3.5 py-2.5 aria-[current]:bg-sunk"
              >
                <span class="flex items-center justify-between gap-2">
                  <StatusLamp size="sm" status={sessionStatus(s)} label={s.id} class="num text-xs" />
                  <span class="num text-[11px] text-ink-3">{s.age}</span>
                </span>
                <span class="truncate text-sm text-ink">{s.title}</span>
              </li>
            {/each}
          </ul>
        {/snippet}
        {#snippet dock()}
          <form
            class="p-2.5"
            onsubmit={(e) => {
              e.preventDefault();
              const text = note.trim();
              if (!text) return;
              append(() => `Note: ${text}`);
              note = "";
              // your own line is one you want to see: back to the end, where the transcript follows again
              if (scroller) scrollToEnd(scroller);
            }}
          >
            <InputGroup>
              <input
                class={INPUT_GROUP.control}
                aria-label={FRAME_TEXT.composer}
                placeholder={FRAME_TEXT.placeholder}
                bind:value={note}
              />
              {#snippet end()}
                <Button type="submit" size="icon-sm" aria-label={FRAME_TEXT.send}><Icon name="send" /></Button>
              {/snippet}
            </InputGroup>
          </form>
        {/snippet}
        <ScrollFollow
          bind:element={scroller}
          label={FRAME_TEXT.transcript}
          onPinnedChange={(now) => (pinned = now)}
          class="col-start-1 row-start-1 px-3.5 py-2.5"
        >
          {#each lines as line (line.n)}
            <p class="flex gap-3 py-0.5 text-sm leading-6 text-ink-2">
              <span class="num w-7 shrink-0 text-right text-[11px] text-ink-3">{line.n}</span>
              <span class="min-w-0">{line.text}</span>
            </p>
          {/each}
        </ScrollFollow>
        {#if !pinned}
          <Button size="sm" class="col-start-1 row-start-1 mr-5 mb-3 self-end justify-self-end" onclick={toLatest}>
            <Icon name="arrow-down" />{FRAME_TEXT.latest}
          </Button>
        {/if}
      </AppFrame>
    </Panel>

    <Panel code="LY-02" title="Panel · footer">
      <KeyValues items={COST_ITEMS} />
      {#snippet footer()}
        <span class="label text-ink-3">{COST_TOTAL.label}</span>
        <span class="num text-sm text-ink">{COST_TOTAL.value}</span>
        <Button size="sm" class="ml-auto">{COST_TOTAL.action}</Button>
      {/snippet}
    </Panel>

    <Panel code="LY-03" title="Panel · fill and scroll" flush scroll class="h-64">
      <ul>
        {#each QUEUE_ROWS as row (row.id)}
          <li class="flex items-center gap-3 border-b border-line px-3.5 py-2 last:border-b-0">
            <StatusLamp status={row.status} label={row.id} class="num w-24 shrink-0 text-xs" />
            <span class="min-w-0 flex-1 truncate text-sm text-ink">{row.title}</span>
            <span class="num shrink-0 text-xs text-ink-3">{row.age}</span>
          </li>
        {/each}
      </ul>
      {#snippet footer()}<span class="label text-ink-3">{QUEUE_FOOTER}</span>{/snippet}
    </Panel>

    <Panel code="LY-04" title="Dialog sides · Menu">
      <div class="flex flex-col gap-4">
        <div class="flex flex-wrap items-center gap-3">
          <Button onclick={() => (sheet = "right")}>{SHEET_TEXT.right.open}</Button>
          <Button onclick={() => (sheet = "bottom")}>{SHEET_TEXT.bottom.open}</Button>
        </div>
        <p class="text-sm leading-6 text-ink-2">
          The same native dialog on another edge: a sheet on the right keeps the page in view beside it, a sheet from
          the bottom is for a phone. Both close with <Kbd>Esc</Kbd> or a press on the backdrop.
        </p>
        <div class="flex flex-wrap items-center gap-3 border-t border-line pt-4">
          <Menu
            side="top"
            label="Mode · {modeLabel(mode)}"
            items={modeItems(mode)}
            onSelect={(id) => {
              last = id;
              if (modeLabel(id)) mode = id;
            }}
          />
          {#if last}<span class="num text-xs text-ink-3">onSelect("{last}")</span>{/if}
        </div>
        <p class="text-sm leading-6 text-ink-2">
          This menu opens upwards, as it would from a dock. A ticked item is a choice, not an action, and a rule starts
          the group of actions.
        </p>
        <Dialog side="right" open={sheet === "right"} onClose={close} title={SHEET_TEXT.right.title}>
          <p>{SHEET_TEXT.right.body}</p>
          <KeyValues items={RUN_FACTS} class="mt-3" />
          {#snippet footer()}<Button onclick={close}>{SHEET_TEXT.right.close}</Button>{/snippet}
        </Dialog>
        <Dialog side="bottom" open={sheet === "bottom"} onClose={close} title={SHEET_TEXT.bottom.title}>
          {SHEET_TEXT.bottom.body}
          {#snippet footer()}
            <Button onclick={close}>{SHEET_TEXT.bottom.cancel}</Button>
            <Button onclick={close}>{SHEET_TEXT.bottom.confirm}</Button>
          {/snippet}
        </Dialog>
      </div>
    </Panel>

    <Panel code="LY-05" title="Tabs · overflow">
      <Tabs defaultSelected={RUN_TABS[0].id}>
        <TabList label="Work order WO-1099">
          {#each RUN_TABS as t (t.id)}<Tab id={t.id} disabled={t.disabled}>{t.label}</Tab>{/each}
        </TabList>
        {#each RUN_TABS as t (t.id)}
          <TabPanel id={t.id} class="text-sm leading-6 text-ink-2">{t.body}</TabPanel>
        {/each}
      </Tabs>
      <p class="mt-3 border-t border-line pt-3 text-sm leading-6 text-ink-2">
        Ten tabs in half a page: the list scrolls sideways and the arrow keys bring the next tab into view. A disabled
        tab is skipped.
      </p>
    </Panel>
    <Panel code="LY-06" title="Panes · chat, canvas, queue" flush class="md:col-span-2"><WorkPanes /></Panel>
    <Panel code="LY-07" title="Panes · side panes that collapse" flush class="md:col-span-2"><FoldPanes /></Panel>
  </div>
</Section>
