import { useEffect, useRef, useState } from "react";

/**
 * True once the element has scrolled a little way into view, and from then
 * on: the landing page's sections rise in once and stay. Without
 * IntersectionObserver (or JavaScript, see `.reveal` in Landing.module.css)
 * everything simply shows.
 */
export function useReveal<T extends Element>(threshold = 0.18) {
  const ref = useRef<T>(null);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const node = ref.current;
    if (!node || shown) return;
    if (typeof IntersectionObserver === "undefined") return setShown(true);
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) setShown(true);
    }, { threshold });
    observer.observe(node);
    return () => observer.disconnect();
  }, [shown, threshold]);
  return [ref, shown] as const;
}
