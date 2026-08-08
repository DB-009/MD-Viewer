import { useEffect, useState } from "react";

type UseInViewOptions = {
  root?: Element | null;
  rootMargin?: string;
  threshold?: number;
  /** Once true, stay true (don't unmount when scrolled away). */
  once?: boolean;
};

/**
 * Tracks whether an element is near the (optional) scroll root / viewport.
 */
export function useInView<T extends HTMLElement>(
  options: UseInViewOptions = {},
) {
  const {
    root = null,
    rootMargin = "400px 0px",
    threshold = 0,
    once = false,
  } = options;
  const [node, setNode] = useState<T | null>(null);
  const [inView, setInView] = useState(false);

  useEffect(() => {
    if (!node) {
      return;
    }

    if (typeof IntersectionObserver === "undefined") {
      setInView(true);
      return;
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setInView(true);
          if (once) {
            observer.unobserve(node);
          }
          return;
        }
        if (!once) {
          setInView(false);
        }
      },
      { root, rootMargin, threshold },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [node, root, rootMargin, threshold, once]);

  return { ref: setNode as (el: T | null) => void, inView };
}
