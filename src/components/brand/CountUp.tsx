import { useEffect, useRef } from "react";

/** Animate visible numbers without rendering the card on every frame. */
export function CountUp({ value, format, duration = 900 }: { value: number; format: (n: number) => string; duration?: number }) {
  const element = useRef<HTMLSpanElement>(null);
  const current = useRef(0);
  const seen = useRef(false);
  const formatter = useRef(format);
  const initial = useRef(format(value));
  formatter.current = format;

  useEffect(() => {
    const node = element.current;
    if (!node) return;
    let frame = 0;
    let observer: IntersectionObserver | undefined;
    const paint = (n: number) => {
      current.current = n;
      node.textContent = formatter.current(n);
    };
    const start = () => {
      seen.current = true;
      const from = current.current;
      if (from === value || duration <= 0) { paint(value); return; }
      const startTime = performance.now();
      let lastPaint = 0;
      const step = (time: number) => {
        const progress = Math.min(1, (time - startTime) / duration);
        if (progress === 1 || time - lastPaint >= 33) {
          paint(from + (value - from) * (1 - Math.pow(1 - progress, 3)));
          lastPaint = time;
        }
        if (progress < 1) frame = requestAnimationFrame(step);
      };
      frame = requestAnimationFrame(step);
    };
    if (seen.current || typeof IntersectionObserver === "undefined") start();
    else {
      observer = new IntersectionObserver((entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          observer?.disconnect();
          start();
        }
      });
      observer.observe(node);
    }
    return () => { observer?.disconnect(); cancelAnimationFrame(frame); };
  }, [value, duration]);

  useEffect(() => {
    if (element.current && seen.current) element.current.textContent = format(current.current);
  }, [format]);

  return <span ref={element} className="num">{initial.current}</span>;
}
