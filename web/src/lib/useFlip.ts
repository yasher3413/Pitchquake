import { useLayoutEffect, useRef } from "react";

/** FLIP reordering: when list items move, slide them from where they were.
 * Attach `register(key)` as each item's ref. Honors reduced motion. */
export function useFlip<K extends string | number>(order: K[]) {
  const nodes = useRef(new Map<K, HTMLElement>());
  const last = useRef(new Map<K, number>());
  const sig = order.join(",");

  useLayoutEffect(() => {
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const next = new Map<K, number>();
    nodes.current.forEach((el, k) => next.set(k, el.offsetTop));
    if (!reduce) {
      next.forEach((top, k) => {
        const before = last.current.get(k);
        const el = nodes.current.get(k);
        if (before == null || !el || before === top || !el.animate) return;
        el.animate([{ transform: `translateY(${before - top}px)` }, { transform: "translateY(0)" }], {
          duration: 650,
          easing: "cubic-bezier(0.16, 1, 0.3, 1)",
        });
      });
    }
    last.current = next;
  }, [sig]);

  return (key: K) => (el: HTMLElement | null) => {
    if (el) nodes.current.set(key, el);
    else nodes.current.delete(key);
  };
}
