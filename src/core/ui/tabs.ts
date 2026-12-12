import { cn } from "../cn";

/** Classes for tabs. The selected tab carries `data-selected`; its marker grows from the centre. */
export const TABS = {
  root: (className?: string) => cn("flex flex-col", className),
  list: (className?: string) => cn("flex gap-0 border-b border-line", className),
  tab: (className?: string) =>
    cn(
      "label group relative -mb-px cursor-default px-3 py-2.5 text-ink-3 outline-none transition-colors duration-150",
      "hover:text-ink data-selected:text-ink focus-visible:focus-ring data-focus-visible:focus-ring disabled:opacity-40 data-disabled:opacity-40",
      className,
    ),
  marker:
    "absolute inset-x-2 bottom-0 h-0.5 origin-center scale-x-0 bg-signal transition-transform duration-200 ease-snap group-data-selected:scale-x-100",
  panel: (className?: string) => cn("pt-3.5 outline-none focus-visible:focus-ring", className),
};

/** Roving-focus arithmetic for a tab list: which index a key press moves to (or null to ignore the key). */
export function nextTabIndex(key: string, current: number, count: number) {
  if (key === "ArrowRight") return (current + 1) % count;
  if (key === "ArrowLeft") return (current - 1 + count) % count;
  if (key === "Home") return 0;
  if (key === "End") return count - 1;
  return null;
}

/**
 * Which tab is current: the wanted one if it exists and is enabled, otherwise the first enabled tab, so the
 * list always has a keyboard entry point. `undefined` only when every tab is disabled or there are none.
 */
export function resolveTab(wanted: string | undefined, tabs: { id: string; disabled?: boolean }[]) {
  const enabled = tabs.filter((t) => !t.disabled);
  return (enabled.find((t) => t.id === wanted) ?? enabled[0])?.id;
}
