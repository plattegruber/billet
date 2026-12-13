<script lang="ts">
  // One numbered section of the page: a ruled heading with a lede, then its panels. The same markup as the React docs.
  import type { Snippet } from "svelte";

  let {
    id,
    code,
    title,
    lede,
    children,
  }: { id: string; code: string; title: string; lede: string; children: Snippet } = $props();
</script>

<section {id} class="flex scroll-mt-16 flex-col gap-5">
  <div class="flex flex-col gap-2 border-t-2 border-ink pt-3 md:flex-row md:items-baseline md:gap-6">
    <h2 class="flex items-baseline gap-3 text-2xl font-medium tracking-tight">
      <span class="num text-sm text-signal-ink">{code}</span>
      {title}
    </h2>
    <p class="max-w-2xl text-sm leading-6 text-ink-2">{lede}</p>
  </div>
  {@render children()}
</section>
