<script lang="ts">
  // Kanban board. Apply `onMove` with the core's `moveCard` (or your own store) and pass the new `cards` back.
  import { attachBoard, board, type BoardHandlers, type BoardProps } from "../core/ui/board";
  import View from "./View.svelte";

  let { onMove, onSelect, onAction, ...props }: Omit<BoardProps, "movable"> & BoardHandlers = $props();
  let el: HTMLDivElement;
  $effect(() =>
    attachBoard(el, {
      onMove: (...a) => onMove?.(...a),
      onSelect: (id) => onSelect?.(id),
      onAction: (...a) => onAction?.(...a),
    }),
  );
</script>

<div bind:this={el}><View node={board({ ...props, movable: !!onMove })} /></div>
