<script lang="ts">
  import type { Theme } from "../../src/core/ui/theme";
  import { themeState } from "../../src/svelte/theme-state";

  let { theme }: { theme: Theme } = $props();
  const page = $derived(themeState(theme));
</script>

<output>{page.current.choice}:{page.current.theme}</output>
