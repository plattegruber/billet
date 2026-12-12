<script lang="ts">
  import { attachMenu, menu, type MenuProps } from "../core/ui/menu";
  import View from "./View.svelte";

  let { onSelect, ...props }: MenuProps & { onSelect?: (id: string) => void } = $props();
  let el: HTMLSpanElement;
  $effect(() => attachMenu(el, { onSelect: (id) => onSelect?.(id) }));
</script>

<span bind:this={el} class="inline-flex"><View node={menu(props)} /></span>
