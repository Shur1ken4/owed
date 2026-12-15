"use client";
/**
 * Hero headline word that softly cycles (Hacked? → Drained? → Rugged? → Exploited?): a slow crossfade with a light
 * blur, no sliding. All words sit stacked in one grid cell, so the cell is as wide as the longest word and the
 * headline never jumps. The first word is what the server renders, screen readers get one stable sentence, and
 * reduced motion keeps the first word still.
 */
import { useEffect, useState } from "react";

export function RotatingWord({ words, label, intervalMs = 3200 }: { words: string[]; label: string; intervalMs?: number }) {
  const [i, setI] = useState(0);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || words.length < 2) return;
    const id = window.setInterval(() => {
      if (!document.hidden) setI((n) => (n + 1) % words.length);
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [words.length, intervalMs]);

  return (
    <span className="relative inline-grid">
      <span className="sr-only">{label}</span>
      {words.map((w, k) => (
        <span
          key={w}
          aria-hidden
          className={`[grid-area:1/1] transition-[opacity,filter] duration-1000 ease-in-out motion-reduce:transition-none ${
            k === i ? "opacity-100 blur-0" : "opacity-0 blur-[6px]"
          }`}
        >
          {w}
        </span>
      ))}
    </span>
  );
}
