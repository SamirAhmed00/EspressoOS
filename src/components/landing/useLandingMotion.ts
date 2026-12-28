import { useEffect, type RefObject } from "react";

/** Suspend decorative loops well outside the viewport without changing their styles. */
export function useLandingMotion(root: RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    const page = root.current;
    if (!page || typeof IntersectionObserver === "undefined") return;
    const blocks = [...page.querySelectorAll<HTMLElement>("main > section, footer")];
    const nearby = new Set<Element>();
    const update = (block: HTMLElement) => {
      block.toggleAttribute("data-motion-offscreen", document.hidden || !nearby.has(block));
    };
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) nearby.add(entry.target);
        else nearby.delete(entry.target);
        update(entry.target as HTMLElement);
      }
    }, { rootMargin: "250px 0px", threshold: 0 });
    const onVisibilityChange = () => blocks.forEach(update);
    blocks.forEach((block) => observer.observe(block));
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", onVisibilityChange);
      blocks.forEach((block) => block.removeAttribute("data-motion-offscreen"));
    };
  }, [root]);
}
