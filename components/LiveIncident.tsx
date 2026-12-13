/**
 * "Live incident" line: the most recent hack Owed covers (last 30 days) and the victim's next step. The live stolen
 * funds, countdown and sources are on the incident page it links to.
 */
import Link from "next/link";
import { io } from "next/cache";
import { claimsSupported, HACKS } from "@/lib/hacks";
import { ago, usd } from "@/lib/format";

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
  const cta = claimsSupported(h) ? { href: `/claim/new?hack=${h.id}`, text: "Check your claim" } : { href: `/hack/${h.id}#register`, text: "Register your loss" };
  // One quiet line above the headline: what happened, and the victim's next step. Detail lives on the incident page.
  return (
    <p className="relative mx-auto mb-8 inline-flex max-w-full flex-wrap items-center justify-center gap-x-2 gap-y-1 rounded-2xl border border-coral/40 sm:rounded-full bg-surface/70 px-4 py-1.5 text-sm backdrop-blur">
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-wide text-coral uppercase">
        <span className="relative flex h-2 w-2" aria-hidden>
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-coral opacity-60 motion-reduce:animate-none" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-coral" />
        </span>
        Live
      </span>
      <Link href={`/hack/${h.id}`} className="text-text hover:underline">
        {h.name} hacked {ago(h.date_utc.value)} · {usd(h.total_loss_usd.value, { compact: true })} lost
      </Link>
      <span className="hidden text-text-faint sm:inline" aria-hidden>·</span>
      <Link href={cta.href} className="font-semibold text-mint hover:underline focus-visible:outline-2 focus-visible:outline-violet">
        {h.name} victims: {cta.text.toLowerCase()} →
      </Link>
    </p>
  );
}
