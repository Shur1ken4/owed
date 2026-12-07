/**
 * The IOU ticket (DESIGN.md §3.1): perforated tear line with side notches, claim facts on top,
 * verified loss (coral) and Owed's offer (mint) below, optional PQ-signed pill and PAID stamp.
 */
import type { ReactNode } from "react";
import { ChainChip, StatusPill } from "./ui";

export interface TicketProps {
  hackName: string;
  date: string;
  chain: string;
  claimId: string;
  lossLabel?: string;
  loss: string;
  offerLabel?: string;
  offer: string;
  pqSigned?: boolean;
  paid?: boolean;
  stampDelay?: boolean; // hero: stamp lands a beat after the page
  caption?: ReactNode; // e.g. "Sample claim"
  className?: string;
}

export function Ticket({ hackName, date, chain, claimId, lossLabel = "Verified loss", loss, offerLabel = "Owed pays you now", offer, pqSigned, paid, stampDelay, caption, className = "" }: TicketProps) {
  return (
    <article className={`relative rounded-[20px] border border-line bg-surface ${className}`} aria-label={`Claim ticket ${claimId}: ${lossLabel} ${loss}, ${offerLabel} ${offer}${paid ? ", paid" : ""}`}>
      <div className="flex items-start justify-between gap-4 p-6 pb-5">
        <div className="min-w-0">
          {caption && <div className="mb-2 text-xs uppercase tracking-wider text-text-faint">{caption}</div>}
          <div className="font-display text-xl font-bold">{hackName}</div>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-text-muted">
            <span>{date}</span>
            <ChainChip chain={chain} />
          </div>
          <div className="mt-3 font-mono text-sm text-text-muted">{claimId}</div>
        </div>
        {pqSigned && (
          <StatusPill kind="pq">
            <svg viewBox="0 0 20 20" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth={1.75} aria-hidden>
              <path d="M10 2l6 2.5v5c0 4-2.7 6.9-6 8.5-3.3-1.6-6-4.5-6-8.5v-5L10 2z" />
              <circle cx="10" cy="9" r="2" />
              <path d="M10 11v3" />
            </svg>
            PQ-signed
          </StatusPill>
        )}
      </div>

      {/* Perforation: dashed line + half-circle notches cut into both edges */}
      <div className="relative h-0" aria-hidden>
        <div className="mx-6 border-t-2 border-dashed border-line" />
        <div className="absolute -left-3 -top-3 h-6 w-6 rounded-full border border-line bg-ink [clip-path:inset(0_0_0_50%)]" />
        <div className="absolute -right-3 -top-3 h-6 w-6 rounded-full border border-line bg-ink [clip-path:inset(0_50%_0_0)]" />
      </div>

      <div className="grid grid-cols-2 gap-4 p-6 pt-5">
        <div>
          <div className="text-sm text-text-muted">{lossLabel}</div>
          <div className="font-display text-[28px] font-bold tabular-nums text-coral sm:text-[32px]">{loss}</div>
        </div>
        <div>
          <div className="text-sm text-text-muted">{offerLabel}</div>
          <div className="font-display text-[28px] font-bold tabular-nums text-mint sm:text-[32px]">{offer}</div>
        </div>
      </div>

      {paid && (
        <div className={`owed-stamp ${stampDelay ? "owed-stamp-late" : ""} pointer-events-none absolute right-6 top-1/2`} aria-hidden>
          <span className="block -rotate-8 rounded-md border-[3px] border-stamp px-4 py-1 font-display text-3xl font-bold uppercase tracking-widest text-stamp [box-shadow:0_0_0_2px_rgba(255,224,102,0.25)]">
            Paid
          </span>
        </div>
      )}
    </article>
  );
}
