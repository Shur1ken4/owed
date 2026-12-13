import Link from "next/link";
import { io } from "next/cache";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AddressMono } from "@/components/AddressMono";
import { Countdown } from "@/components/Countdown";
import { MarketRiskBlock } from "@/components/MarketRisk";
import {
  Arrow,
  BigNumber,
  ButtonLink,
  Card,
  CardTitle,
  ChainChip,
  ChangePill,
  CoinGeckoAttribution,
  ExtLink,
  GeckoTerminalAttribution,
  Legend,
  RecoveryBar,
  Sparkline,
  StatusPill,
} from "@/components/ui";
import { ago, explorerAddress, usd, utcDate, utcTime } from "@/lib/format";
import { claimsSupported, getHack, HACKS } from "@/lib/hacks";
import type { Hack } from "@/lib/hacks/schema";
import { getOutlook, quote, type Outlook } from "@/lib/pricing/outlook";
import { impliedRecovery } from "@/lib/pricing/position";
import { LIMITS } from "@/lib/solana/config";
import { RegisterLoss } from "./RegisterLoss";
import { IncidentLogo } from "@/components/IncidentLogo";

export function generateStaticParams() {
  return HACKS.map((h) => ({ id: h.id }));
}

const host = (u: string) => new URL(u).hostname.replace("www.", "");

function Header({ h }: { h: Hack }) {
  return (
    <header className="py-10 md:py-14">
      <div className="flex flex-wrap items-center gap-2">
        <ChainChip chain={h.chain} />
        <span className="text-sm text-text-muted">
          {utcDate(h.date_utc.value)}
          {h.date_utc.verified ? "" : " (date verified; time of day approximate)"}
        </span>
      </div>
      <div className="mt-3 flex items-center gap-4">
        <IncidentLogo hackId={h.id} name={h.name} size={56} />
        <h1 className="t-h1">{h.name}</h1>
      </div>
      <p className="mt-3 max-w-3xl text-text-muted">{h.summary}</p>
      <p className="mt-3">
        <Link href={`/board?hack=${h.id}`} className="inline-flex items-center gap-1.5 text-sm font-semibold text-violet hover:underline focus-visible:outline-2 focus-visible:outline-violet">
          {h.name} claim market: price chart, order book, trades <Arrow />
        </Link>
      </p>
      {(h.deadline || (!claimsSupported(h) && h.chain === "Solana")) && (
        <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-3">
          {!claimsSupported(h) && h.chain === "Solana" && (
            <ButtonLink href="#register">
              {h.name} victim? Register your loss <Arrow />
            </ButtonLink>
          )}
          {h.deadline && (
            <p className="text-sm text-text-muted">
              <Countdown at={h.deadline.at_utc} label={h.deadline.label} /> · <ExtLink href={h.deadline.sources[0]}>{host(h.deadline.sources[0])}</ExtLink>
              {h.deadline.note && <span className="block text-xs text-text-faint">{h.deadline.note}</span>}
            </p>
          )}
        </div>
      )}
      <div className="mt-6">
        <BigNumber label="Total lost" value={usd(h.total_loss_usd.value)} tone="coral" />
        <p className="mt-2 text-xs text-text-faint">
          Sources:{" "}
          {h.total_loss_usd.sources.map((s, i) => (
            <span key={s}>
              {i > 0 && " · "}
              <ExtLink href={s}>{host(s)}</ExtLink>
            </span>
          ))}
          {h.total_loss_usd.note && <span className="block mt-1">{h.total_loss_usd.note}</span>}
        </p>
      </div>
    </header>
  );
}

function RecoveryCard({ h, o }: { h: Hack; o?: Outlook }) {
  const total = h.total_loss_usd.value;
  const r = o?.recovery ?? {
    recoveredUsd: h.recovery_progress.recovered_so_far_usd?.value ?? 0,
    pledgedUsd: h.recovery_progress.pledged_not_paid_usd?.value ?? 0,
    frozenUsd: h.recovery_progress.items.filter((i) => i.kind === "frozen").reduce((a, i) => a + (i.amount_usd ?? 0), 0),
    items: h.recovery_progress.items,
  };
  const missing = Math.max(0, total - r.recoveredUsd - r.pledgedUsd - r.frozenUsd);
  return (
    <Card>
      <CardTitle>Recovery progress</CardTitle>
      <RecoveryBar total={total} recovered={r.recoveredUsd} pledged={r.pledgedUsd} frozen={r.frozenUsd} />
      <div className="mt-4 grid gap-2 sm:grid-cols-2">
        <Legend swatch="bg-mint" label="Recovered so far" value={usd(r.recoveredUsd)} />
        <Legend swatch="bg-violet" label="Pledged, not paid" value={usd(r.pledgedUsd)} />
        <Legend swatch="bg-amber" label="Frozen" value={usd(r.frozenUsd)} />
        <Legend swatch="bg-surface-2 border border-line" label="Still missing" value={usd(missing)} />
      </div>
      <ul className="mt-5 space-y-2 border-t border-line pt-4 text-sm">
        {r.items.map((i) => (
          <li key={i.label} className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <StatusPill kind={i.kind === "recovered" ? "verified" : i.kind === "pledged" ? "pq" : i.kind === "frozen" ? "estimate" : "neutral"}>
              {i.kind === "recovered" ? "Recovered" : i.kind === "pledged" ? "Pledged" : i.kind === "frozen" ? "Frozen" : "Note"}
            </StatusPill>
            <span className="text-text-muted">{i.label}</span>
            <span className="ml-auto tabular-nums">{i.amount_usd === null ? "—" : usd(i.amount_usd)}</span>
            <ExtLink href={i.source_url} className="text-xs">
              source
            </ExtLink>
          </li>
        ))}
      </ul>
      <p className="mt-4 text-xs text-text-faint">From public statements — not CoinGecko data. &ldquo;Up to&rdquo; pledges are shown at their maximum.</p>
    </Card>
  );
}

function StolenFundsCard({ o }: { o: Outlook }) {
  const f = o.stolenFunds;
  return (
    <Card>
      <CardTitle aside={f.coverage !== "all_tokens" && <StatusPill kind="estimate">{f.coverage === "unavailable" ? "Unavailable" : "Partial: native coins only"}</StatusPill>}>Where the stolen funds are now</CardTitle>
      <BigNumber label={o.stolenCap ? "Held now in published attacker wallets" : "Stolen funds still visible in published attacker wallets"} value={usd(f.totalUsd)} size="md" tone="coral" />
      {o.stolenCap && (
        <p className="mt-2 max-w-2xl text-xs text-text-muted">
          That&apos;s more than the attacker reportedly kept ({usd(o.stolenCap.takeUsd)}, <ExtLink href={o.stolenCap.source}>{host(o.stolenCap.source)}</ExtLink>): these wallets also hold the attacker&apos;s own money. Owed&apos;s model counts at most {usd(o.stolenCap.takeUsd)} as recoverable stolen funds.
        </p>
      )}
      <div className="mt-5 overflow-x-auto rounded-xl border border-line">
        <table className="w-full min-w-[560px] text-left text-sm tabular-nums">
          <thead className="bg-surface-2 text-xs text-text-muted">
            <tr>
              <th scope="col" className="px-4 py-2 font-medium">Wallet</th>
              <th scope="col" className="px-4 py-2 font-medium">Network</th>
              <th scope="col" className="px-4 py-2 text-right font-medium">Holds now</th>
              <th scope="col" className="px-4 py-2 font-medium">Last movement</th>
              <th scope="col" className="px-4 py-2 font-medium">Published by</th>
            </tr>
          </thead>
          <tbody>
            {f.wallets.map((w) => (
              <tr key={w.address} className="border-t border-line">
                <td className="px-4 py-2.5">
                  <AddressMono address={w.address} href={explorerAddress(w.network, w.address)} />
                  <div className="mt-0.5 max-w-[260px] text-xs text-text-muted">{w.role}</div>
                </td>
                <td className="px-4 py-2.5">
                  <ChainChip chain={w.network} />
                </td>
                <td className="px-4 py-2.5 text-right">
                  {w.valueUsd === null ? <span className="text-text-faint" title={w.error}>Unavailable</span> : usd(w.valueUsd)}
                  {w.coverage === "native_only" && <div className="text-xs text-text-faint">native coin only</div>}
                </td>
                <td className="px-4 py-2.5 text-text-muted">{ago(w.lastMovementUtc)}</td>
                <td className="px-4 py-2.5">
                  <ExtLink href={w.sourceUrl} className="text-xs">
                    {host(w.sourceUrl)}
                  </ExtLink>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-xs text-text-muted">{f.note}</p>
      <CoinGeckoAttribution time={o.generatedAt} className="mt-2" />
    </Card>
  );
}

function ProtocolTokenCard({ o }: { o: Outlook }) {
  const t = o.protocolToken;
  if (!t) return null;
  return (
    <Card>
      <CardTitle aside={<ExtLink href={`https://www.coingecko.com/en/coins/${t.coingeckoId}`} className="text-sm">View on CoinGecko</ExtLink>}>Protocol health</CardTitle>
      <div className="flex flex-wrap items-center gap-6">
        <div className="flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element -- CoinGecko-hosted icon URL from the API */}
          {t.image && <img src={t.image} alt="" width={36} height={36} className="rounded-full" />}
          <div>
            <div className="t-h3">{t.symbol}</div>
            <div className="text-sm text-text-muted">{t.role}</div>
          </div>
        </div>
        <BigNumber label="Price now" value={usd(t.priceUsd)} size="md" />
        <div>
          <div className="text-sm text-text-muted">Since the hack</div>
          <div className="mt-1">
            <ChangePill value={t.changeSinceHackPct} />
          </div>
          <div className="mt-1 text-xs text-text-faint">At the hack: {usd(t.priceAtHackUsd)}</div>
        </div>
        <div>
          <div className="text-sm text-text-muted">Market cap</div>
          <div className="t-h3 tabular-nums">{usd(t.marketCapUsd)}</div>
        </div>
        <div>
          <div className="text-sm text-text-muted">7 days</div>
          <Sparkline points={t.sparkline7d} label={`${t.symbol} 7-day price`} />
        </div>
      </div>
      {t.error && <p className="mt-4 text-sm text-amber">{t.error}</p>}
      <CoinGeckoAttribution time={o.generatedAt} className="mt-4" />
    </Card>
  );
}

function RecoveryTokenCard({ o, h }: { o: Outlook; h: Hack }) {
  const rt = o.recoveryToken;
  if (!rt) return null;
  const big = quote(o, 100_000, Number.MAX_SAFE_INTEGER).dex;
  const gt = `https://www.geckoterminal.com/solana/tokens/${rt.mint}`;
  return (
    <Card>
      <CardTitle aside={<ExtLink href={gt} className="text-sm">View on GeckoTerminal</ExtLink>}>Recovery token market: {rt.symbol}</CardTitle>
      <p className="-mt-2 mb-5 text-sm text-text-muted">
        Victims received {rt.symbol} — 1 token per {usd(rt.claimUsdPerToken)} of verified loss. Its DEX price is what the market pays for $1 of claim today.
      </p>
      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
        <BigNumber label="Market pays per $1 of claim" value={rt.marketRate === null ? "Unavailable" : `${(rt.marketRate * 100).toFixed(2)}¢`} size="md" tone="amber" hint="Lowest price among active pools" />
        <BigNumber label="Active liquidity" value={usd(rt.liquidityUsd)} size="md" />
        <BigNumber label="24h volume" value={usd(rt.volume24hUsd)} size="md" />
        <BigNumber label="Holders" value={rt.holders === null ? "Unavailable" : rt.holders.toLocaleString("en-US")} size="md" hint={rt.gtScore !== null ? `GT Score ${Math.round(rt.gtScore)}/100 · via GeckoTerminal` : undefined} />
      </div>
      {rt.redemptionPerToken !== null && (
        <p className="mt-5 text-sm text-text-muted">
          Redeemable today from the recovery pool: {usd(rt.redemptionPerToken)} per {rt.symbol} (burns the token and gives up future recoveries).{" "}
          {h.recovery_token?.redemption_per_token && <ExtLink href={h.recovery_token.redemption_per_token.sources[0]}>source</ExtLink>}
        </p>
      )}
      {big && (
        <div className="mt-5 rounded-xl border border-amber/40 bg-surface-2 p-4 text-sm">
          <StatusPill kind="estimate" /> <span className="ml-2">Selling {Math.round(big.tokens).toLocaleString("en-US")} {rt.symbol} ($100,000 of claims) on these pools would get about <strong className="tabular-nums">{usd(big.proceedsUsd)}</strong> — <strong className="text-coral tabular-nums">{big.priceImpactPct.toFixed(1)}%</strong> lost to slippage.</span>
          <p className="mt-1 text-xs text-text-faint">{big.model}</p>
        </div>
      )}
      {(() => {
        const b = impliedRecovery({ marketRate: rt.marketRate, totalLossUsd: o.hack.totalLossUsd, recoveredUsd: o.recovery.recoveredUsd, pledgedUsd: o.recovery.pledgedUsd, frozenUsd: o.recovery.frozenUsd, stolenNowUsd: o.stolenCountedUsd ?? 0 });
        if (!b || b.marketShare === null) return null;
        const p = (x: number) => `${(x * 100).toFixed(x < 0.1 ? 1 : 0)}%`;
        return (
          <p className="mt-5 rounded-xl border border-line p-4 text-sm text-text-muted">
            <StatusPill kind="assumption">Market vs model</StatusPill>{" "}
            <span className="ml-1">
              Of the <strong className="text-text tabular-nums">{usd(b.outstandingUsd, { compact: true })}</strong> not paid back yet (pledged, frozen, still in attacker wallets), the {rt.symbol} price implies{" "}
              <strong className="text-amber tabular-nums">{p(b.marketShare)}</strong> comes back. Owed&apos;s model assumes <strong className="text-text tabular-nums">{p(b.modelShare)}</strong>. That gap is the trade.
            </span>
          </p>
        );
      })()}
      <MarketRiskBlock rt={rt} />
      <div className="mt-5 overflow-x-auto rounded-xl border border-line">
        <table className="w-full min-w-[560px] text-left text-sm tabular-nums">
          <thead className="bg-surface-2 text-xs text-text-muted">
            <tr>
              <th scope="col" className="px-4 py-2 font-medium">Pool</th>
              <th scope="col" className="px-4 py-2 text-right font-medium">Price</th>
              <th scope="col" className="px-4 py-2 text-right font-medium">Liquidity</th>
              <th scope="col" className="px-4 py-2 text-right font-medium">Trades 24h</th>
              <th scope="col" className="px-4 py-2 font-medium">Used?</th>
            </tr>
          </thead>
          <tbody>
            {rt.pools.slice(0, 6).map((p) => (
              <tr key={p.pool} className="border-t border-line">
                <td className="px-4 py-2.5">
                  <ExtLink href={`https://www.geckoterminal.com/solana/pools/${p.pool}`}>{p.name || p.pool.slice(0, 8)}</ExtLink>
                  <div className="text-xs text-text-faint">{p.dex}</div>
                </td>
                <td className="px-4 py-2.5 text-right">{usd(p.priceUsd)}</td>
                <td className="px-4 py-2.5 text-right">{usd(p.reserveUsd)}</td>
                <td className="px-4 py-2.5 text-right">{p.trades24h}</td>
                <td className="px-4 py-2.5">{p.active ? <StatusPill kind="verified">Active</StatusPill> : <StatusPill kind="unverified">Stale — ignored</StatusPill>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rt.error && <p className="mt-3 text-sm text-amber">{rt.error}</p>}
      <GeckoTerminalAttribution time={o.generatedAt} className="mt-3" />
    </Card>
  );
}

function ClaimCta({ h, o }: { h: Hack; o?: Outlook }) {
  const supported = claimsSupported(h);
  let sample: string | null = null;
  if (o && supported) {
    try {
      sample = usd(quote(o, 10_000, LIMITS.maxBidUsdc).owed.bidUsd);
    } catch {
      sample = null;
    }
  }
  return (
    <Card raised className="lg:sticky lg:top-24">
      <h2 className="t-h3">Were you affected?</h2>
      {supported ? (
        <>
          <p className="mt-2 text-sm text-text-muted">
            {h.loss_mode === "wallet_drain"
              ? "Connect the wallet that was drained. We trace what went to the attacker and price it at that moment."
              : `Connect the wallet that claimed ${h.recovery_token?.symbol ?? "the recovery token"}. We read your official claim and price it.`}
          </p>
          {sample && (
            <p className="mt-4 text-sm">
              Today Owed would pay about <strong className="text-mint tabular-nums">{sample}</strong> for a $10,000 claim. <StatusPill kind="estimate" />
            </p>
          )}
          <ButtonLink href={`/claim/new?hack=${h.id}`} full className="mt-5">
            Check my claim <Arrow />
          </ButtonLink>
          <p className="mt-2 text-xs text-text-faint">No hacked wallet? The claim page has a labelled demo using a real victim&apos;s public loss. Not financial advice.</p>
        </>
      ) : (
        <>
          <p className="mt-2 flex flex-wrap items-center gap-2 text-sm text-text-muted">
            <StatusPill kind="estimate">Offers coming soon</StatusPill>
          </p>
          {h.chain === "Solana" ? (
            <>
              <p className="mt-3 text-sm text-text-muted">
                Instant offers for {h.name} open once the full list of affected deposits is confirmed. Register your loss now and you&apos;re first in line for an offer.
              </p>
              <RegisterLoss hackId={h.id} hackName={h.name} />
            </>
          ) : (
            <p className="mt-3 text-sm text-text-muted">Offers for {h.chain} wallets are coming soon. The recovery outlook on this page is live.</p>
          )}
        </>
      )}
    </Card>
  );
}

async function LiveSections({ h }: { h: Hack }) {
  await io(); // live data: render per request, never baked into the static shell
  let o: Outlook | undefined;
  try {
    o = await getOutlook(h.id)!;
  } catch {
    o = undefined;
  }
  if (!o) {
    return (
      <>
        <div className="space-y-6">
          <RecoveryCard h={h} />
          <Card>
            <p className="text-amber">Live market data is unavailable right now. Please try again in a minute — we never fill gaps with made-up numbers.</p>
          </Card>
        </div>
        <ClaimCta h={h} />
      </>
    );
  }
  return (
    <>
      <div className="min-w-0 space-y-6">
        <RecoveryCard h={h} o={o} />
        <StolenFundsCard o={o} />
        <RecoveryTokenCard o={o} h={h} />
        <ProtocolTokenCard o={o} />
        <Card>
          <CardTitle>Every source on this page</CardTitle>
          <ul className="space-y-1.5 text-sm">
            {o.sources.map((s, i) => (
              <li key={i} className="flex flex-wrap gap-x-2 text-text-muted">
                <span>{s.label}:</span>
                {s.url ? <ExtLink href={s.url}>{host(s.url)}</ExtLink> : <code className="font-mono text-xs text-text-faint break-all">CoinGecko API {s.endpoint?.split("?")[0]}</code>}
                {s.fetchedAt && <span className="text-text-faint">· {utcTime(s.fetchedAt)}</span>}
              </li>
            ))}
          </ul>
        </Card>
      </div>
      <ClaimCta h={h} o={o} />
    </>
  );
}

function LiveFallback() {
  return (
    <div className="lg:col-span-2" role="status">
      <Card>
        <p className="text-text-muted">Asking CoinGecko where the money went…</p>
        <div className="mt-4 h-3 w-full animate-pulse rounded-full bg-surface-2" />
      </Card>
    </div>
  );
}

async function HackPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const h = getHack(id);
  if (!h) notFound();
  return (
    <main className="mx-auto w-full max-w-[1200px] px-4 sm:px-6">
      <Header h={h} />
      <div className="grid items-start gap-6 lg:grid-cols-[1fr_320px]">
        <Suspense fallback={<LiveFallback />}>
          <LiveSections h={h} />
        </Suspense>
      </div>
    </main>
  );
}

export default function Page(props: PageProps<"/hack/[id]">) {
  return (
    <Suspense fallback={<main className="mx-auto w-full max-w-[1200px] px-4 py-14 text-text-muted sm:px-6">Loading incident…</main>}>
      <HackPage params={props.params} />
    </Suspense>
  );
}
