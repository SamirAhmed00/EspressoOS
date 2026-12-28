import { useEffect, useRef, type CSSProperties, type ElementType, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Small pause after a block scrolls into view, before it starts to appear. */
const BASE_DELAY = 40;

type Variant = "up" | "soft" | "fade" | "scale";

type ObserverPool = {
  observer: IntersectionObserver;
  callbacks: Map<Element, (entry: IntersectionObserverEntry) => void>;
};
const observerPools = new Map<string, ObserverPool>();

function observeReveal(
  element: Element,
  rootMargin: string,
  callback: (entry: IntersectionObserverEntry) => void,
) {
  let pool = observerPools.get(rootMargin);
  if (!pool) {
    const callbacks = new Map<Element, (entry: IntersectionObserverEntry) => void>();
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) callbacks.get(entry.target)?.(entry);
    }, { rootMargin, threshold: 0.02 });
    pool = { observer, callbacks };
    observerPools.set(rootMargin, pool);
  }
  pool.callbacks.set(element, callback);
  pool.observer.observe(element);
  const current = pool;
  return () => {
    current.observer.unobserve(element);
    current.callbacks.delete(element);
    if (current.callbacks.size === 0) {
      current.observer.disconnect();
      observerPools.delete(rootMargin);
    }
  };
}

/** Scroll-triggered entrance. Hidden only when JS is available. */
export function Reveal({
  as: Tag = "div", children, className, delay = 0, variant = "up", style, rootMargin = "0px 0px -10% 0px", ...rest
}: { as?: ElementType; children?: ReactNode; className?: string; delay?: number; variant?: Variant; style?: CSSProperties } & Record<string, unknown>) {
  const margin = typeof rootMargin === "string" ? rootMargin : "0px 0px -10% 0px";
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (typeof IntersectionObserver === "undefined") {
      el.setAttribute("data-reveal-done", "true");
      return;
    }
    let timer = 0;
    let frame = 0;
    const stopObserving = observeReveal(el, margin, (e) => {
          if (e.isIntersecting) {
            // Enter from the side the reader is coming from: scrolling down rises up,
            // scrolling back up drops in from the top (the reverse premium replay).
            el.setAttribute("data-from", e.boundingClientRect.top > window.innerHeight / 2 ? "bottom" : "top");
            el.removeAttribute("data-reveal-done");
            cancelAnimationFrame(frame);
            frame = requestAnimationFrame(() => el.setAttribute("data-revealed", "true"));
            window.clearTimeout(timer);
            timer = window.setTimeout(() => el.setAttribute("data-reveal-done", "true"), 1500 + BASE_DELAY + delay);
          } else {
            // Reset once fully out of view so the entrance replays on the way back.
            window.clearTimeout(timer);
            cancelAnimationFrame(frame);
            el.removeAttribute("data-revealed");
            el.removeAttribute("data-reveal-done");
          }
    });
    return () => { window.clearTimeout(timer); cancelAnimationFrame(frame); stopObserving(); };
  }, [delay, margin]);
  return (
    <Tag
      ref={ref}
      className={cn("reveal", variant !== "fade" && `reveal-${variant}`, className)}
      style={{ ...style, ["--reveal-delay" as string]: `${BASE_DELAY + Math.min(delay, 560)}ms`, ["--reveal-mobile-delay" as string]: `${BASE_DELAY + Math.min(delay, 240)}ms` }}
      {...rest}
    >
      {children}
    </Tag>
  );
}
