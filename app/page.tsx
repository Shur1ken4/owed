import Link from "next/link";
import { io } from "next/cache";
import { Suspense } from "react";
import { Ticket } from "@/components/Ticket";
import { LogoMark } from "@/components/Logo";
import { LiveIncidentStrip } from "@/components/LiveIncident";
import { Dawn, Reveal, TiltCard } from "@/components/motion";
import { Arrow, ButtonLink, Card, ChainChip, CoinGeckoAttribution, ExtLink, Legend, RecoveryBar, StatusPill } from "@/components/ui";
import { claimsSupported, HACKS } from "@/lib/hacks";
import { PAST_LOSSES, PAST_LOSSES_SOURCE } from "@/lib/hacks/pastLosses";
import type { Hack } from "@/lib/hacks/schema";
import { usd, utcDate } from "@/lib/format";
import { getOutlook, quote } from "@/lib/pricing/outlook";
import { IncidentLogo } from "@/components/IncidentLogo";
import { ClaimCalculator, type CalcHack } from "@/components/ClaimCalculator";
import { RotatingWord } from "@/components/RotatingWord";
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
        className="-rotate-3 shadow-[0_30px_80px_-30px_rgba(22,21,26,0.35)]"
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
      <div className="mt-4 flex items-center gap-3">
        <IncidentLogo hackId={h.id} name={h.name} size={40} />
        <h3 className="t-h3">{h.name}</h3>
      </div>
      <p className="text-sm text-text-muted">{utcDate(h.date_utc.value)}</p>
      <p className="mt-3 line-clamp-2 text-sm text-text-muted">{h.summary}</p>
      <div className="mt-5" role="group" aria-label={`Total lost: ${usd(total)}`}>
        <div className="text-sm text-text-muted">Total lost</div>
        <div className="t-figure text-coral">{usd(total, { compact: true })}</div>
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
      <div className="mt-auto flex flex-wrap items-center gap-4 pt-6">
        {claimsSupported(h) && (
          <ButtonLink href={`/claim/new?hack=${h.id}`}>
            Sell my claim <Arrow />
          </ButtonLink>
        )}
        <Link href={`/hack/${h.id}`} className="inline-flex items-center gap-1.5 text-sm font-semibold text-violet hover:underline focus-visible:outline-2 focus-visible:outline-violet">
          What happened <Arrow />
        </Link>
        <Link href={`/board?hack=${h.id}`} className="inline-flex items-center gap-1.5 text-sm font-semibold text-violet hover:underline focus-visible:outline-2 focus-visible:outline-violet">
          Claim market <Arrow />
        </Link>
        {!claimsSupported(h) && h.chain === "Solana" && (
          <ButtonLink href={`/hack/${h.id}#register`}>
            Register my loss <Arrow />
          </ButtonLink>
        )}
        {!claimsSupported(h) && <p className="w-full text-xs text-amber">Offers coming soon</p>}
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
    <section aria-label="Incidents tracked" className="owed-tape relative overflow-hidden border-y border-dashed border-line bg-surface/60 py-3">
      <div className="owed-tape-track flex w-max">
        {row(false)}
        {row(true)}
      </div>
      <div className="pointer-events-none absolute inset-y-0 left-0 w-16 bg-gradient-to-r from-paper to-transparent" aria-hidden />
      <div className="pointer-events-none absolute inset-y-0 right-0 w-16 bg-gradient-to-l from-paper to-transparent" aria-hidden />
    </section>
  );
}

const ICONS = {
  wallet: "M3 7.5A2.5 2.5 0 015.5 5h13A2.5 2.5 0 0121 7.5v9a2.5 2.5 0 01-2.5 2.5h-13A2.5 2.5 0 013 16.5v-9zM16 12h2",
  chart: "M4 19V5m0 14h16M8 15l3.5-4 3 2.5L19 8",
  cash: "M12 3v18m4.5-14.5c-.8-1-2.4-1.5-4.5-1.5-2.8 0-4.5 1.3-4.5 3.2 0 4.3 9.5 2.4 9.5 6.8 0 2-1.9 3.5-5 3.5-2.3 0-4-.7-5-2",
  tag: "M3 12.5V4h8.5L21 13.5 13.5 21 3 12.5zM7.5 7.5h.01",
  chain: "M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1-1",
  shield: "M12 3l7 3v5.5c0 4.5-3 7.8-7 9.5-4-1.7-7-5-7-9.5V6l7-3zm-3 9l2 2 4-4",
};
function LogoMarkSmall() {
  return <LogoMark className="h-6 w-6 text-ink" />;
}

function Icon({ d }: { d: string }) {
  return (
    <span className="grid h-11 w-11 place-items-center rounded-xl border border-line bg-surface-2 text-mint">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5" aria-hidden>
        <path d={d} />
      </svg>
    </span>
  );
}

const TRUST = [
  { icon: ICONS.tag, t: "Priced by CoinGecko", d: "Historical, live and on-chain prices." },
  { icon: ICONS.chain, t: "Settled on Solana", d: "Every step has an explorer link." },
  { icon: ICONS.shield, t: "Post-quantum signed", d: "Falcon-512 Claim Passports, verifiable by anyone." },
];

/** Past losses, as big headlines. Display only; sources on the page. */
function PastLosses() {
  const rows = PAST_LOSSES.map((l) => {
    const h = l.hackId ? HACKS.find((x) => x.id === l.hackId) : undefined;
    return { ...l, usd: h ? h.total_loss_usd.value : l.usd };
  }).filter((l) => l.usd > 0);
  const month = (ym: string) => new Date(`${ym}-01T00:00:00Z`).toLocaleDateString("en-GB", { month: "short", year: "numeric", timeZone: "UTC" });
  return (
    <section aria-labelledby="past" className="py-16 md:py-24">
      <p className="t-eyebrow">04 — Track record</p>
        <h2 id="past" className="mt-4 t-h1">
        Hacks happen.<br />
        <span className="text-text-muted">Claims stay.</span>
      </h2>
      <ol className="mt-12 divide-y divide-line border-y border-line">
        {rows.map((l, i) => {
          const body = (
            <>
              <span className="t-figure-xl text-coral">{usd(l.usd, { compact: true })}</span>
              <span className="flex min-w-0 flex-col items-end gap-1 text-right">
                <span className="font-display text-lg font-bold sm:text-2xl">{l.name}</span>
                <span className="flex items-center gap-2 text-sm text-text-faint">
                  {l.returned && <span className="rounded-full bg-mint/10 px-2 py-0.5 text-xs font-medium text-mint">Funds returned</span>}
                  {l.hackId && <span className="rounded-full bg-violet/10 px-2 py-0.5 text-xs font-medium text-violet">On Owed</span>}
                  {month(l.date)}
                </span>
              </span>
            </>
          );
          return (
            <li key={l.name}>
              <Reveal delay={(i % 4) * 80}>
                {l.hackId ? (
                  <Link href={`/hack/${l.hackId}`} className="flex items-center justify-between gap-6 py-5 transition-colors hover:bg-surface/60 sm:py-6">{body}</Link>
                ) : (
                  <div className="flex items-center justify-between gap-6 py-5 sm:py-6">{body}</div>
                )}
              </Reveal>
            </li>
          );
        })}
      </ol>
      <p className="mt-4 text-xs text-text-faint">
        Sources: <ExtLink href={PAST_LOSSES_SOURCE}>rekt.news leaderboard</ExtLink>; Drift and Cetus from Owed&apos;s sourced incident files.
      </p>
      <div className="mt-10 flex flex-wrap items-center gap-4">
        <ButtonLink href="/claim/new">
          Check my claim <Arrow />
        </ButtonLink>
        <ButtonLink href="https://github.com/Shur1ken4/owed/issues/new?title=Add%20incident%3A%20&body=What%20happened%3A%0ADate%20(UTC)%3A%0AChain%3A%0APublic%20source%20for%20the%20loss%3A%0APublished%20attacker%20addresses%20(with%20source)%3A%0A" target="_blank" rel="noopener noreferrer" variant="ghost">
          Request an incident <span aria-hidden>↗</span>
        </ButtonLink>
      </div>
    </section>
  );
}

/** Hero calculator inputs: each incident's live bid-model inputs (same as the real offer), computed on the server. */
async function HeroCalculator() {
  await io(); // live CoinGecko data: per request, never baked into the static shell
  const hacks: CalcHack[] = await Promise.all(
    HACKS.map(async (h) => {
      try {
        const o = await getOutlook(h.id)!;
        return {
          id: h.id,
          name: h.name.replace(/ (Protocol|wallet drain)$/i, ""),
          logo: o.protocolToken?.image ?? null,
          supported: claimsSupported(h),
          inputs: {
            totalHackLossUsd: o.hack.totalLossUsd,
            recoveredUsd: o.recovery.recoveredUsd,
            pledgedUsd: o.recovery.pledgedUsd,
            frozenUsd: o.recovery.frozenUsd,
            stolenFundsNowUsd: o.stolenCountedUsd,
            marketRate: o.recoveryToken?.marketRate ?? null,
          },
          capUsd: LIMITS.maxBidUsdc,
          fetchedAt: o.generatedAt,
        };
      } catch {
        return { id: h.id, name: h.name, logo: null, supported: claimsSupported(h), inputs: null, capUsd: LIMITS.maxBidUsdc, fetchedAt: null };
      }
    }),
  );
  return <ClaimCalculator hacks={hacks} initialId={SAMPLE_HACK} />;
}

/** While live prices load: the plain call to action, so the first paint is never empty. */
function HeroCtaFallback() {
  return (
    <div className="relative mt-8 flex flex-wrap justify-center gap-3">
      <ButtonLink href="/claim/new">
        Get cash for my claim <Arrow />
      </ButtonLink>
    </div>
  );
}

export default function Home() {
  const totalTracked = HACKS.reduce((a, h) => a + h.total_loss_usd.value, 0);
  return (
    <>
      {/* 1. Night: the moment of loss. Dark hero, live loss data, the incident tape. */}
      <section data-night className="night relative overflow-hidden bg-paper text-text">
        <div className="relative mx-auto flex min-h-[calc(100svh-4rem)] w-full max-w-[1200px] flex-col items-center justify-center px-4 pt-16 pb-10 text-center sm:px-6">
          <div className="owed-wash pointer-events-none absolute inset-x-[-10%] top-0 h-[620px]" aria-hidden />
          <Suspense fallback={null}>
            <LiveIncidentStrip />
          </Suspense>
          <h1 className="relative mx-auto max-w-5xl text-balance t-display">
            <RotatingWord words={["Hacked?", "Drained?", "Rugged?", "Exploited?"]} label="Hacked, drained, rugged or exploited?" />
            <br />
            <em className="block text-balance not-italic text-mint">Your claim has a market.</em>
          </h1>
          <p className="relative mx-auto mt-6 max-w-lg text-lg text-text-muted">Don&apos;t wait years for a refund. Turn your hack loss into cash today: sell your claim to a buyer who takes the wait.</p>
          <Suspense fallback={<HeroCtaFallback />}>
            <HeroCalculator />
          </Suspense>
          <Link href="/board" className="relative mt-6 text-sm text-text-muted hover:text-text focus-visible:outline-2 focus-visible:outline-violet">
            Buying claims? See the markets →
          </Link>
          <p className="relative mt-6 text-xs text-text-faint">Prices from CoinGecko · one Solana transaction per trade · devnet demo, test USDC · not financial advice</p>
          <a href="#dawn" className="relative mt-14 inline-flex flex-col items-center gap-2 text-sm text-text-muted hover:text-text focus-visible:outline-2 focus-visible:outline-violet">
            See the way out
            <svg viewBox="0 0 20 20" className="owed-nudge h-5 w-5" fill="none" stroke="currentColor" strokeWidth={1.75} aria-hidden><path d="M5 8l5 5 5-5" /></svg>
          </a>
        </div>
        <IncidentTape />
      </section>

      {/* 2. Dawn: scrolling out of the night, a light rises and the claim gets paid. */}
      <Dawn id="dawn" className="scroll-mt-16">
        <div data-night className="pointer-events-none absolute inset-x-0 top-0 h-[42%]" aria-hidden />
        <div className="owed-sun" aria-hidden />
        <div className="relative mx-auto flex w-full max-w-[1200px] flex-col items-center px-4 pt-32 pb-24 text-center sm:px-6 md:pt-44">
          <div className="owed-dawn-in">
            <p className="t-eyebrow !text-white/60">Your claim still has value</p>
            <h2 className="mt-4 t-h1 text-white">There&apos;s a way out.</h2>
          </div>
          <div className="mx-auto mt-[22rem] w-full max-w-md text-left md:mt-[26rem]">
            <Suspense fallback={<SampleTicketFallback />}>
              <SampleTicket />
            </Suspense>
          </div>
        </div>
      </Dawn>

      {/* 3. Day: how it works, incidents, trust, track record. */}
      <main className="mx-auto w-full max-w-[1200px] px-4 sm:px-6">
      {/* Two sides of one market (like a claims desk: sellers want cash now, buyers want the recovery upside) */}
      <section id="market" aria-labelledby="market-h" className="scroll-mt-24 py-16 md:py-24">
        <p className="t-eyebrow">01 — One market, two sides</p>
        <h2 id="market-h" className="mt-4 t-h2">Cash now, or the upside later.</h2>
        <p className="mt-3 max-w-xl text-text-muted">When a protocol is hacked, each victim is owed whatever gets recovered, often years later and often a few cents per dollar. That right is a claim. Victims sell it for cash now; buyers take the recovery risk. Owed prices it with CoinGecko and settles it in one Solana transaction.</p>
        <div className="mt-10 grid items-stretch gap-4 lg:grid-cols-[1fr_auto_1fr]">
          <div className="flex flex-col rounded-3xl border border-line bg-surface p-8">
            <p className="t-eyebrow !text-coral">If you were hacked</p>
            <h3 className="mt-3 t-h2">Sell your claim.</h3>
            <ol className="mt-6 space-y-3 text-text-muted">
              <li className="flex gap-3"><span className="t-figure !text-base text-text">1</span>Connect the wallet that lost funds.</li>
              <li className="flex gap-3"><span className="t-figure !text-base text-text">2</span>Get a priced, signed Claim Passport.</li>
              <li className="flex gap-3"><span className="t-figure !text-base text-text">3</span>Take Owed&apos;s instant bid, or list your own price.</li>
            </ol>
            <p className="mt-6 text-sm text-text-faint">You get USDC today. The buyer waits for the recovery.</p>
            <div className="mt-auto pt-8">
              <ButtonLink href="/claim/new">Sell my claim <Arrow /></ButtonLink>
            </div>
          </div>
          <div className="flex items-center justify-center py-2 lg:flex-col lg:px-2" aria-hidden>
            <div className="flex items-center gap-3 font-mono text-xs uppercase tracking-[0.14em] text-text-faint lg:flex-col">
              <span className="flex items-center gap-2">claim <span className="text-text">→</span></span>
              <span className="grid h-12 w-12 place-items-center rounded-full border border-line bg-surface"><LogoMarkSmall /></span>
              <span className="flex items-center gap-2"><span className="text-text">←</span> USDC</span>
            </div>
          </div>
          <div className="flex flex-col rounded-3xl border border-line bg-surface p-8">
            <p className="t-eyebrow !text-violet">If you buy distressed claims</p>
            <h3 className="mt-3 t-h2">Buy the upside.</h3>
            <ol className="mt-6 space-y-3 text-text-muted">
              <li className="flex gap-3"><span className="t-figure !text-base text-text">1</span>Browse verified claims, priced in cents per $1.</li>
              <li className="flex gap-3"><span className="t-figure !text-base text-text">2</span>Check the loss, recovery odds and passport.</li>
              <li className="flex gap-3"><span className="t-figure !text-base text-text">3</span>Pay USDC. The claim token lands in your wallet.</li>
            </ol>
            <p className="mt-6 text-sm text-text-faint">If the protocol repays more than you paid, that&apos;s your return. If not, it&apos;s your loss.</p>
            <div className="mt-auto pt-8">
              <ButtonLink href="/board" variant="secondary">Browse markets <Arrow /></ButtonLink>
            </div>
          </div>
        </div>
        <p className="mt-4 text-xs text-text-faint">No buyer yet? Owed&apos;s pool bids instantly, so a seller never waits. Devnet demo: claim tokens are not yet a legal transfer of the underlying claim.</p>
      </section>

      {/* Numbers */}
      <section aria-label="Owed in numbers" className="grid grid-cols-3 divide-x divide-line border-b border-line py-16 text-center md:py-24">
        {[
          [usd(totalTracked, { compact: true }), "losses tracked"],
          ["~60s", "claim to cash"],
          ["1 tx", "all or nothing, on Solana"],
        ].map(([v, l]) => (
          <div key={l}>
            <div className="t-figure-lg">{v}</div>
            <div className="t-eyebrow mt-2">{l}</div>
          </div>
        ))}
      </section>

      {/* Incidents */}
      <section id="incidents" className="scroll-mt-24 py-16 md:py-24">
        <p className="t-eyebrow">02 — Incidents</p>
        <h2 className="mt-4 t-h2">Pick your incident</h2>
        <p className="mt-4 text-text-muted">Every figure links to its source.</p>
        <div className="mt-12 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {HACKS.map((h, i) => (
            <Reveal key={h.id} delay={i * 120} className="flex">
              <IncidentCard h={h} />
            </Reveal>
          ))}
        </div>
      </section>

      {/* Trust */}
      <section id="trust" className="scroll-mt-24 py-16 md:py-24">
        <p className="t-eyebrow">03 — Trust</p>
        <h2 className="mt-4 t-h2">Numbers you can check</h2>
        <div className="mt-12 grid gap-4 md:grid-cols-3">
          {TRUST.map((s, i) => (
            <Reveal key={s.t} delay={i * 120} className="h-full">
              <Card className="flex h-full items-start gap-4">
                <Icon d={s.icon} />
                <div>
                  <h3 className="t-h3">{s.t}</h3>
                  <p className="mt-1 text-sm text-text-muted">{s.d}</p>
                </div>
              </Card>
            </Reveal>
          ))}
        </div>
        <p className="mt-6 text-sm text-text-muted">
          <a href="https://www.coingecko.com/en/api/" target="_blank" rel="noopener noreferrer" className="font-semibold text-text underline-offset-2 hover:underline">
            Powered by CoinGecko API
          </a>
        </p>
      </section>

      <PastLosses />
      </main>
    </>
  );
}
