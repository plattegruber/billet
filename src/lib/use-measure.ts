import { useLayoutEffect, useRef, useState } from "react";

/** Track an element's content-box width so SVG charts can draw at real pixel size. */
export function useMeasure<T extends HTMLElement = HTMLDivElement>(initialWidth = 320) {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(initialWidth);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => setWidth(Math.max(1, Math.floor(el.clientWidth)));
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width] as const;
}
