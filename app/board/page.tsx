import { io } from "next/cache";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { Ticket } from "@/components/Ticket";
import { TokenLogo } from "@/components/TokenLogo";
import { LossBar } from "@/components/market/LossBar";
import { Fills, OrderBook } from "@/components/market/OrderBook";
import { PriceChart } from "@/components/market/PriceChart";
import { ChainChip, CoinGeckoAttribution, StatusPill } from "@/components/ui";
import type { PublicClaim } from "@/lib/claims/public";
import { cents, usd, utcDate } from "@/lib/format";
import { HACKS, claimsSupported, getHack, type Hack } from "@/lib/hacks";
import { lossBreakdown } from "@/lib/market/book";
import { activeListings, bidLadder, bookFor, outlookOrNull, priceHistory, recentFills } from "@/lib/market/data";
import { MARKET_FEE_PCT, buyerTotalUsd } from "@/lib/pricing/fee";
import type { Outlook } from "@/lib/pricing/outlook";
import { riskFromOutlook, type ClaimRisk } from "@/lib/pricing/position";

export const metadata = { title: "Hack claim markets · Owed" };

type SP = Promise<{ hack?: string | string[]; pq?: string | string[]; sort?: string | string[] }>;

const pctOfLoss = (part: number, whole: number) => (whole > 0 ? `${((part / whole) * 100).toFixed(part / whole < 0.1 ? 1 : 0)}%` : "—");

/** One row per incident: the market at a glance. */
function MarketsTable({ hacks, outlooks, listed, current }: { hacks: Hack[]; outlooks: Map<string, Outlook | null>; listed: PublicClaim[]; current: string }) {
  return (
    <div className="mt-8 overflow-x-auto rounded-2xl border border-line bg-surface">
      <table className="w-full min-w-[860px] text-sm">
        <caption className="sr-only">Claim markets, one per incident</caption>
        <thead className="bg-surface-2 text-xs text-text-muted">
          <tr>
            <th scope="col" className="px-4 py-2 text-left font-medium">Market</th>
            <th scope="col" className="px-4 py-2 text-right font-medium">Market price</th>
            <th scope="col" className="px-4 py-2 text-right font-medium">Best ask</th>
            <th scope="col" className="px-4 py-2 text-right font-medium">Owed bid ($10k)</th>
            <th scope="col" className="px-4 py-2 text-right font-medium">Lost</th>
            <th scope="col" className="px-4 py-2 text-right font-medium">Still in attacker wallets</th>
            <th scope="col" className="px-4 py-2"><span className="sr-only">Open</span></th>
          </tr>
        </thead>
        <tbody>
          {hacks.map((h) => {
            const o = outlooks.get(h.id) ?? null;
            const book = bookFor(o, h.id, listed);
            const bid10k = o ? bidLadder(o, h.id).find((b) => b.sizeUsd === 10_000) : undefined;
            const on = current === h.id;
            return (
              <tr key={h.id} className={`border-t border-line ${on ? "bg-surface-2" : ""}`}>
                <th scope="row" className="px-4 py-3 text-left font-normal">
                  <Link href={`/board?hack=${h.id}`} className="flex items-center gap-3 hover:underline" aria-current={on ? "true" : undefined}>
                    <TokenLogo src={o?.protocolToken?.image} name={h.name} size={32} />
                    <span>
                      <span className="block font-medium text-text">{h.name}</span>
                      <span className="mt-0.5 flex items-center gap-2 text-xs text-text-muted">{utcDate(h.date_utc.value)} <ChainChip chain={h.chain} /></span>
                    </span>
                  </Link>
                </th>
                <td className="px-4 py-3 text-right tabular-nums">
                  {o?.recoveryToken?.marketRate != null ? (
                    <>{cents(o.recoveryToken.marketRate)} <span className="block text-xs text-text-muted">{o.recoveryToken.symbol} on DEX</span></>
                  ) : (
                    <span className="text-text-faint">No DEX market yet</span>
                  )}
                </td>
                <td className="px-4 py-3 text-right tabular-nums">
                  {book.bestAsk ? <><span className="text-coral">{cents(book.bestAsk.rate)}</span><span className="block text-xs text-text-muted">{book.asks.length} listing{book.asks.length === 1 ? "" : "s"}</span></> : <span className="text-text-faint">—</span>}
                </td>
                <td className="px-4 py-3 text-right tabular-nums">
                  {bid10k ? <span className="text-mint">{cents(bid10k.bidUsd / 10_000)}</span> : claimsSupported(h) ? <span className="text-text-faint">—</span> : <StatusPill kind="estimate">Coming soon</StatusPill>}
                </td>
                <td className="px-4 py-3 text-right tabular-nums">{usd(h.total_loss_usd.value, { compact: true })}</td>
                <td className="px-4 py-3 text-right tabular-nums">{o?.stolenCountedUsd != null ? <span className="text-coral">{usd(o.stolenCountedUsd, { compact: true })}</span> : <span className="text-text-faint">—</span>}</td>
                <td className="px-4 py-3 text-right"><Link href={`/board?hack=${h.id}`} className="text-violet hover:underline">{on ? "Open ↓" : "Open"}</Link></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function Stat({ label, value, note, tone = "" }: { label: ReactNode; value: ReactNode; note?: ReactNode; tone?: string }) {
  return (
    <div>
      <dt className="text-xs text-text-muted">{label}</dt>
      <dd className={`mt-1 t-figure tabular-nums ${tone}`}>{value}</dd>
      {note && <dd className="text-xs text-text-faint">{note}</dd>}
    </div>
  );
}

/** One incident's market: what happened, the numbers, the chart, the book and the trades. */
async function MarketPanel({ hack, o, listed, all }: { hack: Hack; o: Outlook | null; listed: PublicClaim[]; all: Awaited<ReturnType<typeof activeListings>>["all"] }) {
  const book = bookFor(o, hack.id, listed);
  const bid10k = o ? bidLadder(o, hack.id).find((b) => b.sizeUsd === 10_000) : undefined;
  const [history, fills] = await Promise.all([o ? priceHistory(o, hack.id).catch(() => null) : null, recentFills(all, hack.id)]);
  const supported = claimsSupported(hack);
  // Why offers aren't open yet, per incident: Solana hacks wait for the affected-deposit list (victims can register);
  // other chains wait for wallet support.
  const solana = hack.chain === "Solana";
  const register = solana ? (
    <Link className="text-violet hover:underline" href={`/hack/${hack.id}#register`}>{hack.name} victim? Register your loss →</Link>
  ) : (
    <Link className="text-violet hover:underline" href={`/hack/${hack.id}`}>See the live recovery outlook →</Link>
  );
  const pending = solana ? <>Owed&apos;s instant bid opens once {hack.name}&apos;s affected deposits are confirmed.</> : <>Offers for {hack.chain} wallets are coming soon.</>;
  const rt = o?.recoveryToken ?? null;
  return (
    <section aria-labelledby="market-h" className="mt-8 rounded-3xl border border-line bg-surface p-6 md:p-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-4">
          <TokenLogo src={o?.protocolToken?.image} name={hack.name} size={56} />
          <div>
            <h2 id="market-h" className="t-h2">{hack.name} claims</h2>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-text-muted">
              <span>Hacked {utcDate(hack.date_utc.value)}</span>
              <ChainChip chain={hack.chain} />
              {supported ? <StatusPill kind="verified">Instant offers open</StatusPill> : <StatusPill kind="estimate">Offers coming soon</StatusPill>}
            </div>
          </div>
        </div>
        <Link href={`/hack/${hack.id}`} className="inline-flex h-10 items-center rounded-full border border-line px-4 text-sm font-medium hover:border-text">What happened & where the money is →</Link>
      </div>
      <p className="mt-4 max-w-3xl text-text-muted">{hack.summary}</p>

      <dl className="mt-6 grid grid-cols-2 gap-x-6 gap-y-4 border-y border-line py-5 md:grid-cols-3 lg:grid-cols-6">
        <Stat label="Market price" value={rt?.marketRate != null ? cents(rt.marketRate) : "—"} note={rt ? `${rt.symbol} on DEX, per $1 of claim` : "No claim token trades yet"} />
        <Stat label="Best ask" value={book.bestAsk ? cents(book.bestAsk.rate) : "—"} tone={book.bestAsk ? "text-coral" : ""} note={`${book.asks.length} listing${book.asks.length === 1 ? "" : "s"}`} />
        <Stat label="Owed bid ($10k claim)" value={bid10k ? cents(bid10k.bidUsd / 10_000) : supported ? "—" : "Soon"} tone={bid10k ? "text-mint" : ""} note={bid10k ? "Firm, paid instantly" : supported ? undefined : solana ? "After deposits are confirmed" : `${hack.chain} support coming soon`} />
        <Stat label="Lost in the hack" value={usd(hack.total_loss_usd.value, { compact: true })} tone="text-coral" />
        <Stat label="Paid back so far" value={o ? pctOfLoss(o.recovery.recoveredUsd, o.hack.totalLossUsd) : "—"} note={o ? usd(o.recovery.recoveredUsd, { compact: true }) : undefined} />
        <Stat label="Still in attacker wallets" value={o?.stolenCountedUsd != null ? usd(o.stolenCountedUsd, { compact: true }) : "—"} note={o?.stolenCap ? "Valued live, capped at the attacker's take" : "Valued live"} />
      </dl>

      {o && (
        <div className="mt-6">
          <LossBar totalUsd={o.hack.totalLossUsd} segments={lossBreakdown(o.hack.totalLossUsd, { recoveredUsd: o.recovery.recoveredUsd, frozenUsd: o.recovery.frozenUsd, pledgedUsd: o.recovery.pledgedUsd, attackerUsd: o.stolenCountedUsd })} />
        </div>
      )}

      {history && (
        <div className="mt-8">
          <PriceChart h={history} bestAskRate={book.bestAsk?.rate ?? null} bidRate={bid10k ? bid10k.bidUsd / 10_000 : null} />
        </div>
      )}

      <h3 className="mt-8 t-h3">Order book</h3>
      <p className="mt-1 mb-4 text-sm text-text-muted">Sellers are hack victims listing their claims. The buy side is Owed&apos;s pool, with a firm bid that depends on claim size. Prices are per $1 of verified loss.</p>
      <OrderBook
        book={book}
        referenceRate={rt?.marketRate ?? null}
        refLabel={rt ? `${rt.symbol} market price` : null}
        emptyBids={supported ? "Owed's pool isn't bidding right now." : <>{pending} {register}</>}
        emptyAsks={supported ? <>No listings yet. Victims list a claim from <Link className="text-violet hover:underline" href="/claim/new">Sell a claim</Link> → &ldquo;List it instead&rdquo;.</> : <>Listings open together with instant offers. {register}</>}
      />

      <h3 className="mt-8 t-h3">Recent trades</h3>
      <p className="mt-1 mb-4 text-sm text-text-muted">Claims sold to Owed&apos;s pool and bought on this board, each one Solana devnet transaction.</p>
      <Fills fills={fills} />
      <CoinGeckoAttribution time={history?.fetchedAt ?? o?.generatedAt} className="mt-5" />
    </section>
  );
}

async function Board({ searchParams }: { searchParams: SP }) {
  await io();
  const sp = await searchParams;
  const hackParam = typeof sp.hack === "string" ? sp.hack : "";
  const hack = hackParam ? getHack(hackParam) ?? null : null;
  const pqOnly = sp.pq === "1";
  const sortNew = sp.sort === "new";
  const { all, listed } = await activeListings();
  const outlooks = new Map(await Promise.all(HACKS.map(async (h) => [h.id, await outlookOrNull(h.id)] as const)));

  let rows = listed;
  if (hack) rows = rows.filter((r) => r.hackId === hack.id);
  if (pqOnly) rows = rows.filter((r) => r.pqSigned);

  // Live risk per listing (same maths as each claim's risk panel): cost incl. fee vs live market and Owed's model.
  const risk = new Map<string, ClaimRisk>();
  for (const r of rows) {
    const o = outlooks.get(r.hackId);
    if (o && r.askUsd !== null && r.claimUsd > 0) risk.set(r.id, riskFromOutlook(o, r.claimUsd, buyerTotalUsd(r.askUsd)));
  }
  // "Best value first": cheapest against the live market (or against the model when no market exists).
  const value = (id: string) => {
    const k = risk.get(id);
    if (!k || k.costUsd === null) return Infinity;
    return k.costUsd / (k.markUsd ?? k.modelUsd ?? Infinity);
  };
  rows = [...rows].sort((a, b) => (sortNew ? (b.listedAt ?? "").localeCompare(a.listedAt ?? "") : value(a.id) - value(b.id)));
  const generatedAt = [...outlooks.values()].find(Boolean)?.generatedAt;

  const filterLink = (q: Record<string, string>) => {
    const u = new URLSearchParams({ ...(hack ? { hack: hack.id } : {}), ...(pqOnly ? { pq: "1" } : {}), ...(sortNew ? { sort: "new" } : {}), ...q });
    for (const [k, v] of [...u]) if (!v) u.delete(k);
    return `/board${u.size ? `?${u}` : ""}`;
  };
  const chip = (href: string, on: boolean, label: ReactNode, key: string) => (
    <Link key={key} href={href} aria-current={on ? "true" : undefined} className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-sm ${on ? "border-violet text-text" : "border-line text-text-muted hover:text-text"}`}>{label}</Link>
  );

  return (
    <>
      <MarketsTable hacks={HACKS} outlooks={outlooks} listed={listed} current={hack?.id ?? ""} />
      <p className="mt-2 text-sm text-text-muted">Prices are cents per $1 of loss. <strong className="font-medium text-text">Ask</strong>: the cheapest price a victim is selling at. <strong className="font-medium text-text">Bid</strong>: what Owed&apos;s pool pays right now.</p>
      <CoinGeckoAttribution time={generatedAt} className="mt-1" />

      {hack && <MarketPanel hack={hack} o={outlooks.get(hack.id) ?? null} listed={listed} all={all} />}

      <h2 className="mt-12 t-h3">{hack ? `${hack.name} claims for sale` : "All claims for sale"}</h2>
      <nav aria-label="Filters" className="mt-4 flex flex-wrap gap-2">
        {chip(filterLink({ hack: "" }), !hack, "All incidents", "all")}
        {HACKS.map((h) => chip(filterLink({ hack: h.id }), hack?.id === h.id, <><TokenLogo src={outlooks.get(h.id)?.protocolToken?.image} name={h.name} size={18} />{h.name}</>, h.id))}
        {chip(filterLink({ pq: pqOnly ? "" : "1" }), pqOnly, "PQ-signed only", "pq")}
        <span className="mx-1 hidden w-px bg-line sm:block" aria-hidden />
        {chip(filterLink({ sort: "" }), !sortNew, "Best value vs market", "value")}
        {chip(filterLink({ sort: "new" }), sortNew, "Newest", "new")}
      </nav>
      {rows.length === 0 ? (
        <div className="mt-6 rounded-2xl border border-dashed border-line p-8 text-center">
          <p className="t-h3">{hack ? `No ${hack.name} claims listed yet.` : `No claims for sale${pqOnly ? " with this filter" : " right now"}.`}</p>
          <p className="mt-2 text-text-muted">
            {hack && !claimsSupported(hack) ? (
              hack.chain === "Solana" ? (
                <>Listings open together with instant offers. <Link className="text-violet hover:underline" href={`/hack/${hack.id}#register`}>{hack.name} victim? Register your loss</Link>.</>
              ) : (
                <>Listings for {hack.chain} claims are coming soon. <Link className="text-violet hover:underline" href={`/hack/${hack.id}`}>See the live recovery outlook</Link>.</>
              )
            ) : (
              <>Hack victims list claims from <Link className="text-violet hover:underline" href="/claim/new">Sell a claim</Link> (&ldquo;List it instead&rdquo;).</>
            )}
          </p>
        </div>
      ) : (
        <ul className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {rows.map((r) => (
            <li key={r.id} className="flex flex-col gap-3">
              <Link href={`/claim/${r.id}`} className="block rounded-2xl focus-visible:outline-2 focus-visible:outline-violet">
                <Ticket hackName={`${r.hackName} hack`} logo={<TokenLogo src={outlooks.get(r.hackId)?.protocolToken?.image} name={r.hackName} size={28} />} date={utcDate(r.hackDate)} chain={r.chain} claimId={r.id} loss={usd(r.claimUsd)} offerLabel="Asking price" offer={usd(r.askUsd)} pqSigned={r.pqSigned} caption={r.demo ? "Demo claim" : "Claim"} />
              </Link>
              {r.askUsd !== null && r.claimUsd > 0 && (
                <div className="flex items-baseline justify-between gap-2 px-1">
                  <span className="t-figure">{cents(r.askUsd / r.claimUsd)}<span className="ml-1 text-sm font-sans text-text-muted">per $1 of loss</span></span>
                  {(() => {
                    const k = risk.get(r.id);
                    if (!k || k.costUsd === null) return null;
                    if (k.marketRate === null) return <span className="text-sm text-text-muted">No market price</span>;
                    const vs = (k.costUsd / (k.markUsd ?? 1) - 1) * 100;
                    return (
                      <span className="text-sm text-text-muted">
                        Market {cents(k.marketRate)} ·{" "}
                        <span className={vs <= 0 ? "text-mint" : "text-coral"}>
                          {Math.abs(vs).toFixed(0)}% {vs <= 0 ? "below" : "above"}
                        </span>
                      </span>
                    );
                  })()}
                </div>
              )}
              {(() => {
                const k = risk.get(r.id);
                if (!k) return null;
                return (
                  <dl className="grid grid-cols-2 gap-x-3 gap-y-1 px-1 text-sm">
                    <dt className="text-text-muted">You pay (incl. {MARKET_FEE_PCT}% fee)</dt>
                    <dd className="text-right tabular-nums">{usd(k.costUsd)}</dd>
                    <dt className="text-text-muted">P&amp;L at live market</dt>
                    <dd className={`text-right tabular-nums ${k.pnlAtMarketUsd === null ? "text-text-faint" : k.pnlAtMarketUsd >= 0 ? "text-mint" : "text-coral"}`}>
                      {k.pnlAtMarketUsd === null ? "No market" : `${k.pnlAtMarketUsd >= 0 ? "+" : "−"}${usd(Math.abs(k.pnlAtMarketUsd))}`}
                    </dd>
                    <dt className="inline-flex items-center gap-1 text-text-muted">Owed model value <StatusPill kind="estimate" /></dt>
                    <dd className="text-right tabular-nums">{usd(k.modelUsd)}</dd>
                    <dt className="text-text-muted">Break-even recovery</dt>
                    <dd className="text-right tabular-nums">{k.breakEvenRate === null ? "—" : cents(k.breakEvenRate)}</dd>
                  </dl>
                );
              })()}
              <Link href={`/claim/${r.id}`} className="inline-flex h-12 items-center justify-center rounded-full bg-ink px-6 font-semibold text-paper hover:bg-ink/85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet">Buy claim</Link>
            </li>
          ))}
        </ul>
      )}
      {rows.length > 0 && <CoinGeckoAttribution time={generatedAt} className="mt-6" />}
    </>
  );
}

export default function Page({ searchParams }: PageProps<"/board">) {
  return (
    <main id="main" className="mx-auto w-full max-w-[1200px] px-4 py-16 sm:px-6">
      <p className="t-eyebrow">Markets</p>
      <h1 className="mt-4 t-h1">Hack claim markets</h1>
      <p className="mt-3 max-w-2xl text-text-muted">
        Every hack leaves victims holding a claim. Here they sell it for cash today, and traders buy it at a discount to keep whatever the recovery pays.
        <span className="block text-sm text-text-faint">Devnet demo · test USDC · not financial advice</span>
      </p>
      <Suspense fallback={<p className="mt-8 text-text-muted">Loading markets…</p>}>
        <Board searchParams={searchParams} />
      </Suspense>
      <section aria-label="How buying works" className="mt-16 grid gap-3 rounded-3xl border border-line bg-surface p-6 md:grid-cols-3 md:p-8">
        {[
          ["1", "Pick a verified claim", "Each loss is priced by CoinGecko at the hack minute and post-quantum signed."],
          ["2", "Pay in one transaction", `USDC goes to the seller, a ${MARKET_FEE_PCT}% fee to Owed, the claim token to you. Or none of it happens.`],
          ["3", "Hold for the recovery", "You pay cents per $1. If the protocol repays more, the difference is your return."],
        ].map(([n, t, d]) => (
          <div key={n} className="flex gap-4">
            <span className="t-figure text-violet">{n}</span>
            <div>
              <p className="font-medium text-text">{t}</p>
              <p className="mt-1 text-sm text-text-muted">{d}</p>
            </div>
          </div>
        ))}
        <p className="text-xs text-text-faint md:col-span-3">Sellers pay no fee; buyers pay {MARKET_FEE_PCT}% on top of the price. Risk: recoveries can pay little or nothing, and can take years. Upside is Owed&apos;s estimate, not a promise. Devnet demo: not yet a legal transfer of the claim.</p>
      </section>
    </main>
  );
}
