import { useLayoutEffect, useRef, useState, type RefObject } from "react";

/** The width of an element, so that a drawing keeps its texts at 12 pixels. */
export function useWidth(): readonly [RefObject<HTMLDivElement | null>, number] {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(640);
  useLayoutEffect(() => {
    const watch = new ResizeObserver((entries) => {
      const seen = Math.floor(entries[0]?.contentRect.width ?? 0);
      if (seen > 0) {
        setWidth(seen);
      }
    });
    if (box.current !== null) {
      watch.observe(box.current);
    }
    return () => {
      watch.disconnect();
    };
  }, []);
  return [box, width];
}
