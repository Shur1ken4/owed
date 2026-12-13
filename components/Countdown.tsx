"use client";
import { useEffect, useState } from "react";

/** Live countdown to a sourced deadline ("Bounty offer expires in 25h 12m"). Renders the fixed UTC time until mounted. */
export function Countdown({ at, label, className }: { at: string; label: string; className?: string }) {
  const end = Date.parse(at);
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const id = setInterval(tick, 30_000);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, []);
  const utc = `${new Date(end).toISOString().slice(0, 16).replace("T", " ")} UTC`;
  if (now === null) return <span className={className}>{label}: {utc}</span>;
  const ms = end - now;
  if (ms <= 0) return <span className={className}>{label}: passed {utc}</span>;
  const h = Math.floor(ms / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  return (
    <span className={className} title={utc}>
      {label} in{" "}
      <strong className="tabular-nums">
        {h}h {String(m).padStart(2, "0")}m
      </strong>
    </span>
  );
}
