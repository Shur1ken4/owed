"use client";
import { useEffect, useState, type ReactNode } from "react";

/** The sticky header turns "night" while it sits over a dark area (any element marked data-night).
 *  Re-checks on scroll, resize and page changes (DOM mutations), so it needs no router hooks. */
export function HeaderShell({ children }: { children: ReactNode }) {
  const [night, setNight] = useState(false);
  useEffect(() => {
    let raf = 0;
    const update = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const under = [...document.querySelectorAll("[data-night]")].some((el) => {
          const r = el.getBoundingClientRect();
          return r.top <= 65 && r.bottom > 64;
        });
        setNight(under);
      });
    };
    update();
    const mo = new MutationObserver(update);
    mo.observe(document.body, { childList: true, subtree: true });
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      cancelAnimationFrame(raf);
      mo.disconnect();
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, []);
  return (
    <header className={`sticky top-0 z-20 border-b border-line bg-paper/85 text-text backdrop-blur transition-colors duration-500 ${night ? "night" : ""}`}>
      {children}
    </header>
  );
}
