import { cn } from "../cn";
import { h, type VNode } from "../vnode";

/** A 4×4 punched plate derived from a name, so workers are recognisable without avatars. */
export function identityPlate(seed: string, active: boolean, className?: string): VNode {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) hash = Math.imul(hash ^ seed.charCodeAt(i), 16777619);
  const cells: VNode[] = [];
  for (let i = 0; i < 8; i++) {
    if (((hash >>> i) & 1) !== 1) continue;
    const x = i % 2,
      y = Math.floor(i / 2);
    // mirrored left/right so every plate is symmetric
    cells.push(
      h("rect", { x: x * 4, y: y * 4, width: 3.4, height: 3.4, fill: "currentColor" }),
      h("rect", { x: (3 - x) * 4, y: y * 4, width: 3.4, height: 3.4, fill: "currentColor" }),
    );
  }
  return h(
    "svg",
    {
      viewBox: "0 0 16 16",
      "aria-hidden": "true",
      class: cn(
        "size-8 shrink-0 rounded-xs border border-ink bg-paper p-0.5",
        active ? "text-signal" : "text-ink",
        className,
      ),
    },
    cells,
  );
}
