/**
 * Owed design-system primitives (DESIGN.md §5). Server-safe (no hooks) — interactive pieces live in their own
 * "use client" files. Colour never carries meaning alone: every pill/number pairs colour with a word or sign.
 */
import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { pct, utcTime } from "@/lib/format";

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

/* ---------- Buttons (real <a>/<button>, 48px, 14px radius, violet focus ring) ---------- */
type Variant = "primary" | "secondary" | "ghost";
const btn = (v: Variant, full?: boolean) =>
  cx(
    "inline-flex h-12 items-center justify-center gap-2 rounded-[14px] px-5 text-base font-semibold transition-colors duration-150",
    "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet",
    "aria-disabled:pointer-events-none aria-disabled:opacity-40 disabled:opacity-40",
    v === "primary" && "bg-mint text-ink hover:bg-[#62f5b3]",
    v === "secondary" && "bg-violet text-ink hover:bg-[#b9a2fb]",
    v === "ghost" && "border border-line text-text hover:bg-surface-2",
    full && "w-full",
  );

export function ButtonLink({ variant = "primary", full, className, ...p }: ComponentProps<typeof Link> & { variant?: Variant; full?: boolean }) {
  return <Link {...p} className={cx(btn(variant, full), className)} />;
}

export function Button({ variant = "primary", full, className, ...p }: ComponentProps<"button"> & { variant?: Variant; full?: boolean }) {
  return <button type="button" {...p} className={cx(btn(variant, full), className)} />;
}

/* ---------- Card ---------- */
export function Card({ className, raised, ...p }: ComponentProps<"section"> & { raised?: boolean }) {
  return <section {...p} className={cx("rounded-[20px] border border-line p-6", raised ? "bg-surface-2" : "bg-surface", className)} />;
}

export function CardTitle({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
      <h2 className="font-display text-xl font-bold sm:text-[22px]">{children}</h2>
      {aside}
    </div>
  );
}

/* ---------- Status pills ---------- */
type Pill = "verified" | "estimate" | "assumption" | "unverified" | "devnet" | "pq" | "neutral" | "loss";
export function StatusPill({ kind, children }: { kind: Pill; children?: ReactNode }) {
  const label =
    children ??
    { verified: "Verified", estimate: "Estimate", assumption: "Assumption", unverified: "Unverified", devnet: "Devnet", pq: "PQ-signed", neutral: "", loss: "" }[kind];
  return (
    <span
      className={cx(
        "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap",
        kind === "verified" && "bg-surface-2 text-mint",
        (kind === "estimate" || kind === "assumption") && "bg-surface-2 text-amber",
        kind === "unverified" && "border border-dashed border-amber text-amber",
        kind === "devnet" && "border border-violet text-violet",
        kind === "pq" && "bg-surface-2 text-violet",
        kind === "neutral" && "bg-surface-2 text-text-muted",
        kind === "loss" && "bg-surface-2 text-coral",
      )}
    >
      {kind === "verified" && <Check />}
      {label}
    </span>
  );
}

export function Check({ className = "h-3.5 w-3.5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={2} className={className} aria-hidden>
      <path d="M4 10.5l4 4 8-9" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function Arrow({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={1.75} className={className} aria-hidden>
      <path d="M4 10h12m-5-5l5 5-5 5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function ExtLink({ href, children, className }: { href: string; children: ReactNode; className?: string }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={cx("text-violet underline-offset-2 hover:underline", className)}>
      {children}
      <span aria-hidden> ↗</span>
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  );
}

/* ---------- Big number ---------- */
type Tone = "mint" | "coral" | "amber" | "text";
const toneCls: Record<Tone, string> = { mint: "text-mint", coral: "text-coral", amber: "text-amber", text: "text-text" };
export function BigNumber({ label, value, tone = "text", size = "lg", hint }: { label: string; value: string; tone?: Tone; size?: "lg" | "md"; hint?: ReactNode }) {
  return (
    <div role="group" aria-label={`${label}: ${value}`}>
      <div className="text-sm text-text-muted">{label}</div>
      <div className={cx("font-display font-bold tabular-nums leading-tight", size === "lg" ? "text-[40px] sm:text-[56px]" : "text-[28px] sm:text-[32px]", toneCls[tone])}>{value}</div>
      {hint && <div className="mt-1 text-sm text-text-muted">{hint}</div>}
    </div>
  );
}

/* ---------- % change pill: ▲/▼ + sign, mint up / coral down ---------- */
export function ChangePill({ value, label }: { value: number | null; label?: string }) {
  if (value === null || !Number.isFinite(value)) return <span className="text-xs text-text-faint">Unavailable</span>;
  const up = value >= 0;
  return (
    <span className={cx("inline-flex items-center gap-1 rounded-full bg-surface-2 px-2 py-0.5 text-xs font-medium tabular-nums", up ? "text-mint" : "text-coral")}>
      <span aria-hidden>{up ? "▲" : "▼"}</span>
      {pct(value)}
      {label && <span className="text-text-faint"> {label}</span>}
    </span>
  );
}

/* ---------- Sparkline (no axes; mint if up over the period, coral if down) ---------- */
export function Sparkline({ points, width = 120, height = 36, label }: { points: number[]; width?: number; height?: number; label: string }) {
  if (points.length < 2) return <span className="text-xs text-text-faint">Unavailable</span>;
  const min = Math.min(...points);
  const max = Math.max(...points);
  const span = max - min || 1;
  const d = points.map((p, i) => `${i ? "L" : "M"}${((i / (points.length - 1)) * width).toFixed(1)},${(height - 2 - ((p - min) / span) * (height - 4)).toFixed(1)}`).join("");
  const up = points[points.length - 1] >= points[0];
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`${label}: ${up ? "up" : "down"} ${pct((points[points.length - 1] / points[0] - 1) * 100)} over the period`}>
      <path d={d} fill="none" stroke={up ? "var(--mint)" : "var(--coral)"} strokeWidth={1.75} strokeLinejoin="round" />
    </svg>
  );
}

/* ---------- Attribution (CoinGecko attribution guide: approved text, linked; never implies partnership) ---------- */
export function CoinGeckoAttribution({ time, className }: { time?: string; className?: string }) {
  return (
    <p className={cx("text-xs text-text-faint", className)}>
      <a href="https://www.coingecko.com" target="_blank" rel="noopener noreferrer" className="underline-offset-2 hover:underline">
        Data provided by CoinGecko
      </a>
      {time && <> · as of {utcTime(time)}</>}
    </p>
  );
}

export function GeckoTerminalAttribution({ time, className }: { time?: string; className?: string }) {
  return (
    <p className={cx("text-xs text-text-faint", className)}>
      <a href="https://www.geckoterminal.com" target="_blank" rel="noopener noreferrer" className="underline-offset-2 hover:underline">
        On-chain data provided by GeckoTerminal
      </a>
      {time && <> · as of {utcTime(time)}</>}
    </p>
  );
}

/* ---------- Devnet transaction link ---------- */
export function TxLink({ signature, cluster = "devnet", children }: { signature: string; cluster?: "devnet" | "mainnet"; children?: ReactNode }) {
  const href = `https://explorer.solana.com/tx/${signature}${cluster === "devnet" ? "?cluster=devnet" : ""}`;
  return <ExtLink href={href}>{children ?? "View tx"}</ExtLink>;
}

/* ---------- Progress bar: recovered (mint) · pledged (violet, striped) · missing (track) ---------- */
export function RecoveryBar({ total, recovered, pledged = 0, frozen = 0 }: { total: number; recovered: number; pledged?: number; frozen?: number }) {
  const w = (v: number) => `${Math.min(100, Math.max(0, (v / total) * 100))}%`;
  const recPct = (recovered / total) * 100;
  return (
    <div>
      <div
        className="flex h-3 w-full overflow-hidden rounded-full bg-surface-2"
        role="img"
        aria-label={`Recovered ${pct(recPct, false)} of the loss${pledged ? `, pledged but not paid ${pct((pledged / total) * 100, false)}` : ""}${frozen ? `, frozen ${pct((frozen / total) * 100, false)}` : ""}`}
      >
        <div className="owed-bar-fill h-full bg-mint" style={{ width: w(recovered) }} />
        {frozen > 0 && <div className="owed-bar-fill h-full bg-amber/70" style={{ width: w(frozen), animationDelay: "150ms" }} />}
        {pledged > 0 && <div className="owed-bar-fill h-full bg-[repeating-linear-gradient(45deg,var(--violet)_0_4px,transparent_4px_8px)]" style={{ width: w(pledged), animationDelay: "300ms" }} />}
      </div>
    </div>
  );
}

export function Legend({ swatch, label, value }: { swatch: string; label: string; value: string }) {
  return (
    <div className="flex items-center gap-2 text-sm">
      <span className={cx("h-2.5 w-2.5 shrink-0 rounded-full", swatch)} aria-hidden />
      <span className="text-text-muted">{label}</span>
      <span className="ml-auto font-medium tabular-nums">{value}</span>
    </div>
  );
}

export function ChainChip({ chain }: { chain: string }) {
  return <span className="inline-flex rounded-full border border-line px-2.5 py-0.5 text-xs text-text-muted">{chain}</span>;
}

export function Unavailable({ why }: { why?: string }) {
  return (
    <span className="text-text-faint" title={why}>
      Unavailable
    </span>
  );
}
