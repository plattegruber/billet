<script lang="ts">
  // A read-only board in a centre pane, with links and badges: the same panel as the React docs (src/docs/select-demos.tsx).
  import { Board, Panel } from "@/svelte";
  import { PANE_CARDS, PANE_COLUMNS } from "../docs/select-samples";

  let selected = $state("WO-1093");
  const card = $derived(PANE_CARDS.find((c) => c.id === selected));
</script>

<Panel code="P-05" title="Board in a centre pane" flush>
  <div class="grid md:grid-cols-[10rem_1fr_12rem]">
    <ul class="flex flex-col gap-1.5 border-line p-3 text-sm text-ink-2 max-md:border-b md:border-r">
      <li class="label text-ink-3">Projects</li>
      <li class="text-ink">Checkout</li>
      <li>Billing</li>
      <li>Search</li>
    </ul>
    <div class="p-3">
      <Board
        label="Work orders in Checkout"
        columns={PANE_COLUMNS}
        cards={PANE_CARDS}
        selectedId={selected}
        onSelect={(id) => (selected = id)}
      />
    </div>
    <div class="flex flex-col gap-1 border-line p-3 text-sm max-md:border-t md:border-l">
      <span class="label text-ink-3">Selected</span>
      <span class="num text-ink-2">{card?.id}</span>
      <span class="text-ink">{card?.title}</span>
    </div>
  </div>
</Panel>
