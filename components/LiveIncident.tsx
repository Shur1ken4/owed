/**
 * "Live incident" strip: the most recent hack Owed covers (last 30 days), with the stolen funds still in the
 * attacker's wallets valued live by CoinGecko, a sourced countdown, and the victim call to action.
 */
import Link from "next/link";
import { io } from "next/cache";
import { Countdown } from "./Countdown";
import { claimsSupported, HACKS } from "@/lib/hacks";
import { ago, usd } from "@/lib/format";
import { getOutlook } from "@/lib/pricing/outlook";

const RECENT_MS = 30 * 24 * 3_600_000;

export function latestIncident(now = Date.now()) {
  return [...HACKS]
    .filter((h) => now - Date.parse(h.date_utc.value) < RECENT_MS)
    .sort((a, b) => Date.parse(b.date_utc.value) - Date.parse(a.date_utc.value))[0];
}

export async function LiveIncidentStrip() {
  await io();
  const h = latestIncident();
  if (!h) return null;
  let stillHeld: number | null = null;
  try {
    stillHeld = (await getOutlook(h.id)!).stolenFunds.totalUsd;
  } catch {
    stillHeld = null;
  }
  const cta = claimsSupported(h) ? { href: `/claim/new?hack=${h.id}`, text: `${h.name} victim? Check your claim` } : { href: `/hack/${h.id}#register`, text: `${h.name} victim? Register your loss` };
  return (
    <div className="relative mx-auto mb-8 w-full max-w-2xl rounded-2xl border border-coral/40 bg-surface/70 px-4 py-3 text-left text-sm backdrop-blur">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-wide text-coral uppercase">
          <span className="relative flex h-2 w-2" aria-hidden>
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-coral opacity-60 motion-reduce:animate-none" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-coral" />
          </span>
          Live incident
        </span>
        <Link href={`/hack/${h.id}`} className="font-semibold text-text hover:underline">
          {h.name} hacked {ago(h.date_utc.value)}: {usd(h.total_loss_usd.value, { compact: true })} lost
        </Link>
      </div>
      <p className="mt-1 text-text-muted">
        {stillHeld !== null && stillHeld > 0 && (
          <>
            <strong className="text-text tabular-nums">{usd(stillHeld, { compact: true })}</strong> still sits in the attacker&apos;s wallets (CoinGecko, live).{" "}
          </>
        )}
        {h.deadline && <Countdown at={h.deadline.at_utc} label="Bounty offer expires" />}
      </p>
      <Link href={cta.href} className="mt-2 inline-flex items-center gap-1 font-semibold text-mint hover:underline focus-visible:outline-2 focus-visible:outline-violet">
        {cta.text} →
      </Link>
    </div>
  );
}
