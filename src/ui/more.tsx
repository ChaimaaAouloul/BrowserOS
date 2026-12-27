import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';

/**
 * Long lists draw what fits first, then more while one scrolls. Give a `key` that changes when the
 * list becomes another one. Place `end` after the last row.
 */
export function useMore(total: number, key: string, first = 120) {
  const [state, setState] = useState({ key, n: first });
  const shown = state.key === key ? state.n : first;
  const stop = useRef(() => {});
  const grow = useCallback(
    (to?: number) =>
      setState((s) => ({ key, n: Math.max(to ?? 0, (s.key === key ? s.n : first) + first * 2) })),
    [key, first],
  );
  const watch = useCallback(
    (el: HTMLElement | null) => {
      stop.current();
      if (!el) return;
      const io = new IntersectionObserver((e) => e.some((x) => x.isIntersecting) && grow(), {
        root: el.closest('.overflow-y-auto'),
        rootMargin: '1200px 0px',
      });
      io.observe(el);
      stop.current = () => io.disconnect();
    },
    // A new observer after each step tells at once whether the end is still in sight.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [grow, shown],
  );
  useEffect(() => () => stop.current(), []);
  const end: ReactNode = shown < total && <div ref={watch} aria-hidden className="col-span-full h-px" />;
  return { shown, grow, end };
}
