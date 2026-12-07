import Link from "next/link";
import { io } from "next/cache";
import { Suspense } from "react";
import { Ticket } from "@/components/Ticket";
import { Reveal, TiltCard } from "@/components/motion";
import { Arrow, ButtonLink, Card, ChainChip, CoinGeckoAttribution, ExtLink, Legend, RecoveryBar, StatusPill } from "@/components/ui";
import { claimsSupported, HACKS } from "@/lib/hacks";
import type { Hack } from "@/lib/hacks/schema";
import { usd, utcDate } from "@/lib/format";
import { getOutlook, quote } from "@/lib/pricing/outlook";
import { LIMITS } from "@/lib/solana/config";

const KIND: Record<Hack["kind"], string> = {
  protocol_exploit: "Protocol exploit",
  wallet_drain: "Wallet drain",
  exchange_hack: "Exchange hack",
  scam: "Scam",
};

const SAMPLE_CLAIM_USD = 10_000;
const SAMPLE_HACK = "drift";

/** Sample ticket: a hypothetical $10,000 claim, priced by today's live model (never a made-up offer). */
async function SampleTicket() {
  await io(); // live data: render per request, never baked into the static shell
  const hack = HACKS.find((h) => h.id === SAMPLE_HACK)!;
  let offer = "Unavailable";
  let at: string | undefined;
  try {
    const o = await getOutlook(SAMPLE_HACK)!;
    offer = usd(quote(o, SAMPLE_CLAIM_USD, LIMITS.maxBidUsdc).owed.bidUsd);
    at = o.generatedAt;
  } catch {
    /* show Unavailable, never a placeholder number */
  }
  return (
    <div>
      <TiltCard>
      <Ticket
        className="-rotate-3 shadow-[0_0_80px_rgba(167,139,250,0.18)]"
        caption="Sample claim (hypothetical $10,000 loss)"
        hackName={`${hack.name} hack`}
        date={utcDate(hack.date_utc.value)}
        chain={hack.chain}
        claimId="OWED-SAMPLE"
        loss={usd(SAMPLE_CLAIM_USD)}
        offer={offer}
        paid
        stampDelay
      />
      </TiltCard>
      <p className="mt-5 text-xs text-text-faint">Offer from today&apos;s live model for a claim this size. Estimate, not financial advice.</p>
      <CoinGeckoAttribution time={at} />
    </div>
  );
}

function SampleTicketFallback() {
  const hack = HACKS.find((h) => h.id === SAMPLE_HACK)!;
  return (
    <Ticket className="-rotate-3" caption="Sample claim" hackName={`${hack.name} hack`} date={utcDate(hack.date_utc.value)} chain={hack.chain} claimId="OWED-SAMPLE" loss={usd(SAMPLE_CLAIM_USD)} offer="…" />
  );
}

function IncidentCard({ h }: { h: Hack }) {
  const total = h.total_loss_usd.value;
  const recovered = h.recovery_progress.recovered_so_far_usd?.value ?? 0;
  const pledged = h.recovery_progress.pledged_not_paid_usd?.value ?? 0;
  const frozen = h.recovery_progress.items.filter((i) => i.kind === "frozen").reduce((a, i) => a + (i.amount_usd ?? 0), 0);
  return (
    <Card className="flex w-full flex-col transition-[translate,border-color] duration-200 hover:-translate-y-1 hover:border-violet/50">
      <div className="flex flex-wrap items-center gap-2">
        <StatusPill kind="neutral">{KIND[h.kind]}</StatusPill>
        <ChainChip chain={h.chain} />
        {h.recovery_token && <StatusPill kind="neutral">Recovery token: {h.recovery_token.symbol}</StatusPill>}
      </div>
      <h3 className="mt-4 font-display text-[22px] font-bold">{h.name}</h3>
      <p className="text-sm text-text-muted">{utcDate(h.date_utc.value)}</p>
      <p className="mt-3 text-sm text-text-muted">{h.summary}</p>
      <div className="mt-5" role="group" aria-label={`Total lost: ${usd(total)}`}>
        <div className="text-sm text-text-muted">Total lost</div>
        <div className="font-display text-[32px] font-bold tabular-nums text-coral">{usd(total, { compact: true })}</div>
      </div>
      <div className="mt-4 space-y-2">
        <RecoveryBar total={total} recovered={recovered} pledged={pledged} frozen={frozen} />
        <Legend swatch="bg-mint" label="Recovered so far" value={recovered ? `${usd(recovered, { compact: true })} · ${((recovered / total) * 100).toFixed(1)}%` : "None reported"} />
        {pledged > 0 && <Legend swatch="bg-violet" label="Pledged, not paid" value={usd(pledged, { compact: true })} />}
        {frozen > 0 && <Legend swatch="bg-amber" label="Frozen" value={usd(frozen, { compact: true })} />}
      </div>
      <p className="mt-3 text-xs text-text-faint">
        Source: <ExtLink href={h.total_loss_usd.sources[0]}>{new URL(h.total_loss_usd.sources[0]).hostname.replace("www.", "")}</ExtLink>
        {!h.total_loss_usd.verified && <> · <StatusPill kind="unverified" /></>}
      </p>
      <div className="mt-auto pt-6">
        <Link href={`/hack/${h.id}`} className="inline-flex items-center gap-1.5 font-semibold text-violet hover:underline focus-visible:outline-2 focus-visible:outline-violet">
          View recovery outlook <Arrow />
        </Link>
        {!claimsSupported(h) && <p className="mt-2 text-xs text-amber">Outlook only — automatic loss proof for {h.chain} is coming.</p>}
      </div>
    </Card>
  );
}

/** Receipt-tape ticker: every real incident we track, from the registry (each figure is sourced on its card). */
function IncidentTape() {
  const items = HACKS.map((h) => {
    const rec = h.recovery_progress.recovered_so_far_usd?.value ?? 0;
    const pct = rec ? `${((rec / h.total_loss_usd.value) * 100).toFixed(1)}% recovered` : "nothing recovered yet";
    return { id: h.id, name: h.name, date: utcDate(h.date_utc.value), chain: h.chain, lost: usd(h.total_loss_usd.value, { compact: true }), pct };
  });
  const row = (hidden: boolean) => (
    <ul className="flex shrink-0 items-center" aria-hidden={hidden || undefined}>
      {[...items, ...items].map((i, n) => (
        <li key={`${i.id}-${n}`} className="flex items-center gap-3 whitespace-nowrap px-6 font-mono text-[13px] uppercase tracking-wider">
          <Link href={`/hack/${i.id}`} tabIndex={hidden ? -1 : undefined} className="text-text hover:text-violet">{i.name}</Link>
          <span className="text-text-faint">{i.date} · {i.chain}</span>
          <span className="text-coral">−{i.lost}</span>
          <span className="text-mint">{i.pct}</span>
          <span className="ml-3 text-line" aria-hidden>✂ - - - -</span>
        </li>
      ))}
    </ul>
  );
  return (
    <section aria-label="Incidents tracked" className="owed-tape relative -mx-4 overflow-hidden border-y border-dashed border-line bg-surface/60 py-3 sm:-mx-6">
      <div className="owed-tape-track flex w-max">
        {row(false)}
        {row(true)}
      </div>
      <div className="pointer-events-none absolute inset-y-0 left-0 w-16 bg-gradient-to-r from-ink to-transparent" aria-hidden />
      <div className="pointer-events-none absolute inset-y-0 right-0 w-16 bg-gradient-to-l from-ink to-transparent" aria-hidden />
    </section>
  );
}

export default function Home() {
  const totalTracked = HACKS.reduce((a, h) => a + h.total_loss_usd.value, 0);
  return (
    <main className="mx-auto w-full max-w-[1200px] px-4 sm:px-6">
      {/* 1. Hero */}
      <section className="relative grid items-center gap-12 py-16 md:grid-cols-[1.1fr_1fr] md:py-24">
        <div className="owed-dots pointer-events-none absolute inset-0 -z-10" aria-hidden />
        <div>
          <h1 className="font-display text-[40px] font-bold leading-[1.05] tracking-[-0.02em] sm:text-[64px]">Lost money in a hack? Get paid today.</h1>
          <p className="mt-6 max-w-xl text-lg text-text-muted">
            Owed turns your claim from any hack, drain or exploit into cash now. Every loss verified and priced with CoinGecko data, settled in seconds on Solana.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <ButtonLink href="#incidents">
              Check my claim <Arrow />
            </ButtonLink>
            <ButtonLink href="#how" variant="ghost">
              How it works
            </ButtonLink>
          </div>
          <p className="mt-6 text-sm text-text-faint">Devnet demo · test USDC only · not financial advice</p>
        </div>
        <div className="mx-auto w-full max-w-md md:pr-4">
          <Suspense fallback={<SampleTicketFallback />}>
            <SampleTicket />
          </Suspense>
        </div>
      </section>

      <IncidentTape />

      {/* 2. How it works */}
      <section id="how" className="scroll-mt-24 py-12 md:py-16">
        <h2 className="font-display text-2xl font-bold sm:text-[32px]">How it works</h2>
        <div className="mt-8 grid gap-4 md:grid-cols-3">
          {[
            ["1 · Prove your loss", "Pick the incident and connect your wallet. We rebuild what left it and price every asset at the moment of the hack with CoinGecko."],
            ["2 · See what it's worth", "Where the stolen money is now, what's been recovered, and what the market pays for claims like yours — every number sourced."],
            ["3 · Get paid in 60 seconds", "Accept Owed's offer and one Solana transaction swaps your claim token for USDC. Both happen, or neither does."],
          ].map(([t, d], i) => (
            <Reveal key={t} delay={i * 120}>
              <Card className="h-full">
                <h3 className="font-display text-xl font-bold">{t}</h3>
                <p className="mt-2 text-text-muted">{d}</p>
              </Card>
            </Reveal>
          ))}
        </div>
      </section>

      {/* 3. Incidents */}
      <section id="incidents" className="scroll-mt-24 py-12 md:py-16">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl font-bold sm:text-[32px]">Incidents we cover</h2>
            <p className="mt-2 max-w-2xl text-text-muted">
              Hacks, drains and exploits — with or without a recovery plan. {HACKS.length} real incidents, {usd(totalTracked, { compact: true })} lost in total. Every figure links to its source.
            </p>
          </div>
        </div>
        <div className="mt-8 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {HACKS.map((h, i) => (
            <Reveal key={h.id} delay={i * 120} className="flex">
              <IncidentCard h={h} />
            </Reveal>
          ))}
        </div>
        <Card raised className="mt-4 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h3 className="font-display text-xl font-bold">My incident isn&apos;t listed</h3>
            <p className="mt-1 text-sm text-text-muted">
              Tell us what happened and where it was reported. We add incidents once the loss and the attacker addresses have a public source — never on a guess.
            </p>
          </div>
          <ButtonLink
            variant="ghost"
            href="https://github.com/Shur1ken4/owed/issues/new?title=Add%20incident%3A%20&body=What%20happened%3A%0ADate%20(UTC)%3A%0AChain%3A%0APublic%20source%20for%20the%20loss%3A%0APublished%20attacker%20addresses%20(with%20source)%3A%0A"
            target="_blank"
            rel="noopener noreferrer"
            className="shrink-0"
          >
            Request an incident <span aria-hidden>↗</span>
          </ButtonLink>
        </Card>
      </section>

      {/* 4. Why trust the numbers */}
      <section id="trust" className="scroll-mt-24 py-12 md:py-16">
        <h2 className="font-display text-2xl font-bold sm:text-[32px]">Why trust the numbers</h2>
        <div className="mt-8 grid gap-4 md:grid-cols-3">
          {[
            ["Priced by CoinGecko at the moment of the hack", "Historical prices for every asset, on-chain pool data for long-tail tokens, live values for the attacker's wallets."],
            ["Settled on-chain", "Every step — your claim token, the sale, the payout — has a transaction link you can check yourself."],
            ["Post-quantum signed Claim Passports", "Claims can take years to pay out, so each passport is signed with Falcon-512 and its fingerprint is recorded on Solana. Anyone can check one on the Verify page."],
          ].map(([t, d], i) => (
            <Reveal key={t} delay={i * 120}>
              <Card className="h-full">
                <h3 className="font-display text-lg font-bold">{t}</h3>
                <p className="mt-2 text-sm text-text-muted">{d}</p>
              </Card>
            </Reveal>
          ))}
        </div>
        <p className="mt-6 text-sm text-text-muted">
          <a href="https://www.coingecko.com/en/api/" target="_blank" rel="noopener noreferrer" className="font-semibold text-text underline-offset-2 hover:underline">
            Powered by CoinGecko API
          </a>{" "}
          — prices, market data, on-chain pools and wallet balances.
        </p>
      </section>
    </main>
  );
}
