"use client";
/**
 * Hero headline word that cycles (Hacked? → Drained? → Rugged? → Exploited?). All words sit stacked in one grid cell,
 * so the cell is as wide as the longest word and the headline never jumps. The first word is what the server renders,
 * screen readers get one stable sentence, and reduced motion keeps the first word still.
 */
import { useEffect, useState } from "react";

export function RotatingWord({ words, label, intervalMs = 2200 }: { words: string[]; label: string; intervalMs?: number }) {
  const [i, setI] = useState(0);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || words.length < 2) return;
    const id = window.setInterval(() => {
      if (!document.hidden) setI((n) => (n + 1) % words.length);
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [words.length, intervalMs]);

  return (
    <span className="relative -my-[0.12em] inline-grid overflow-hidden py-[0.12em] align-bottom">
      <span className="sr-only">{label}</span>
      {words.map((w, k) => {
        const prev = (i - 1 + words.length) % words.length;
        const state = k === i ? "translate-y-0 opacity-100 delay-150" : k === prev ? "-translate-y-[0.6em] opacity-0" : "translate-y-[0.6em] opacity-0";
        return (
          <span
            key={w}
            aria-hidden
            className={`[grid-area:1/1] transition-[transform,opacity] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${state}`}
          >
            {w}
          </span>
        );
      })}
    </span>
  );
}
