import { useEffect, useRef } from "react";
import { attachBoard, board, type BoardHandlers, type BoardProps as CoreBoardProps } from "../core/ui/board";
import { render, type ReactProps } from "./view";

export type BoardProps = ReactProps<Omit<CoreBoardProps, "movable">> & BoardHandlers;
/** Kanban board. Apply `onMove` with the core's `moveCard` (or your own store) and pass the new `cards` back. */
export function Board({ onMove, onSelect, className, ...p }: BoardProps) {
  const ref = useRef<HTMLDivElement>(null);
  const handlers = useRef<BoardHandlers>({});
  handlers.current = { onMove, onSelect };
  useEffect(
    () =>
      attachBoard(ref.current!, {
        onMove: (...a) => handlers.current.onMove?.(...a),
        onSelect: (id) => handlers.current.onSelect?.(id),
      }),
    [],
  );
  return <div ref={ref}>{render(board({ ...p, movable: !!onMove, class: className }))}</div>;
}
