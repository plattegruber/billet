<script lang="ts">
  import type { Snippet } from "svelte";
  import { statClass, statHead, type StatOptions } from "../core/ui/stat";
  import View from "./View.svelte";

  // `children` is the slot under the value, typically a <Sparkline />.
  let { class: className, children, ...head }: StatOptions & { children?: Snippet } = $props();
</script>

<div class={statClass(className)}>
  <View node={statHead(head)} />
  {@render children?.()}
</div>
