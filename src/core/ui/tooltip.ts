/** Classes for the tooltip bubble: ink-on-paper inverted so it reads as an annotation. */
export const TOOLTIP_CLASS = "max-w-64 rounded-xs bg-ink px-2 py-1 text-xs text-paper";

/**
 * Add `id` to an element's `aria-describedby` without disturbing what is already there (a field's hint or error).
 * Returns a cleanup that takes out only that id.
 */
export function describeWith(el: Element, id: string): () => void {
  const read = () => (el.getAttribute("aria-describedby") ?? "").split(/\s+/).filter(Boolean);
  if (!read().includes(id)) el.setAttribute("aria-describedby", [...read(), id].join(" "));
  return () => {
    const rest = read().filter((x) => x !== id);
    if (rest.length) el.setAttribute("aria-describedby", rest.join(" "));
    else el.removeAttribute("aria-describedby");
  };
}
