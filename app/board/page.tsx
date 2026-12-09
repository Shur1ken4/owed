import { io } from "next/cache";
import Link from "next/link";
import { Suspense } from "react";
import { Ticket } from "@/components/Ticket";
import { CoinGeckoAttribution, StatusPill } from "@/components/ui";
import { publicClaim, type PublicClaim } from "@/lib/claims/public";
import { listClaims } from "@/lib/claims/store";
import { usd, utcDate } from "@/lib/format";
import { HACKS } from "@/lib/hacks";
import { MARKET_FEE_PCT, buyerTotalUsd } from "@/lib/pricing/fee";
import { reconcileListing } from "@/lib/solana/market";

export const metadata = { title: "Claims board · Owed" };

type SP = Promise<{ hack?: string | string[]; pq?: string | string[] }>;

async function Listings({ searchParams }: { searchParams: SP }) {
  await io();
  const sp = await searchParams;
  const hack = typeof sp.hack === "string" ? sp.hack : "";
  const pqOnly = sp.pq === "1";
  const all = await listClaims();
  const active = await Promise.all(all.filter((c) => c.status === "listing" || c.status === "listed").map((c) => reconcileListing(c).catch(() => c)));
  let rows: PublicClaim[] = await Promise.all(active.filter((c) => c.status === "listed").map(publicClaim));
  if (hack) rows = rows.filter((r) => r.hackId === hack);
  if (pqOnly) rows = rows.filter((r) => r.pqSigned);
  rows.sort((a, b) => (b.listedAt ?? "").localeCompare(a.listedAt ?? ""));
  const recent = (await Promise.all(all.filter((c) => c.status === "bought").map(publicClaim))).slice(-3).reverse();

  const filterLink = (q: Record<string, string>) => {
    const u = new URLSearchParams({ ...(hack ? { hack } : {}), ...(pqOnly ? { pq: "1" } : {}), ...q });
    for (const [k, v] of [...u]) if (!v) u.delete(k);
    return `/board${u.size ? `?${u}` : ""}`;
  };
  const chip = (href: string, on: boolean, label: string) => (
    <Link key={label} href={href} aria-current={on ? "true" : undefined} className={`rounded-full border px-3 py-1 text-sm ${on ? "border-violet text-text" : "border-line text-text-muted hover:text-text"}`}>{label}</Link>
  );

  return (
    <>
      <nav aria-label="Filters" className="mt-6 flex flex-wrap gap-2">
        {chip(filterLink({ hack: "" }), !hack, "All incidents")}
        {HACKS.map((h) => chip(filterLink({ hack: h.id }), hack === h.id, h.name))}
        {chip(filterLink({ pq: pqOnly ? "" : "1" }), pqOnly, "PQ-signed only")}
      </nav>
      {rows.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-dashed border-line p-10 text-center">
          <p className="t-h3">No claims for sale{hack || pqOnly ? " with these filters" : " right now"}.</p>
          <p className="mt-2 text-text-muted">Hack victims list claims here from the <Link className="text-violet hover:underline" href="/claim/new">claim flow</Link> (&ldquo;List it instead&rdquo;).</p>
        </div>
      ) : (
        <ul className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {rows.map((r) => (
            <li key={r.id} className="flex flex-col gap-3">
              <Link href={`/claim/${r.id}`} className="block rounded-2xl focus-visible:outline-2 focus-visible:outline-violet">
                <Ticket hackName={`${r.hackName} hack`} date={utcDate(r.hackDate)} chain={r.chain} claimId={r.id} loss={usd(r.claimUsd)} offerLabel="Asking price" offer={usd(r.askUsd)} pqSigned={r.pqSigned} caption={r.demo ? "Demo claim" : "Claim"} />
              </Link>
              {r.askUsd !== null && r.claimUsd > 0 && (
                <div className="flex items-baseline justify-between gap-2 px-1">
                  <span className="t-figure">{((r.askUsd / r.claimUsd) * 100).toFixed(1)}¢<span className="ml-1 text-sm font-sans text-text-muted">per $1 of loss</span></span>
                  {r.fairValueUsd !== null && r.askUsd > 0 && (
                    <span className="text-sm text-text-muted">Upside at fair value <span className={r.fairValueUsd >= buyerTotalUsd(r.askUsd) ? "text-mint" : "text-coral"}>{r.fairValueUsd >= buyerTotalUsd(r.askUsd) ? "+" : ""}{((r.fairValueUsd / buyerTotalUsd(r.askUsd) - 1) * 100).toFixed(0)}%</span></span>
                  )}
                </div>
              )}
              <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-sm text-text-muted">
                <span>Owed fair value {usd(r.fairValueUsd)} <StatusPill kind="estimate" /></span>
                {r.discountPct !== null && <span className={r.discountPct >= 0 ? "text-mint" : "text-amber"}>{r.discountPct >= 0 ? `${r.discountPct.toFixed(1)}% below` : `${Math.abs(r.discountPct).toFixed(1)}% above`} fair value</span>}
              </div>
              <Link href={`/claim/${r.id}`} className="inline-flex h-12 items-center justify-center rounded-full bg-ink px-6 font-semibold text-paper hover:bg-ink/85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet">Buy claim</Link>
            </li>
          ))}
        </ul>
      )}
      {recent.length > 0 && (
        <section className="mt-12">
          <h2 className="t-h3">Recently bought</h2>
          <ul className="mt-3 space-y-1 text-sm text-text-muted">
            {recent.map((r) => (
              <li key={r.id}><Link className="text-violet hover:underline" href={`/claim/${r.id}`}>{r.id}</Link> · {r.hackName} · verified {usd(r.claimUsd)}</li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

export default function Page({ searchParams }: PageProps<"/board">) {
  return (
    <main id="main" className="mx-auto w-full max-w-[1200px] px-4 py-16 sm:px-6">
      <p className="t-eyebrow">Marketplace</p>
      <h1 className="mt-4 t-h1">Buy hack claims</h1>
      <p className="mt-3 max-w-2xl text-text-muted">
        Victims sell their claim for cash today. You buy it at a discount and keep whatever the recovery pays.
        <span className="block text-sm text-text-faint">Devnet demo · test USDC · not financial advice</span>
      </p>
      <CoinGeckoAttribution className="mt-2" />
      <section aria-label="How buying works" className="mt-10 grid gap-3 rounded-3xl border border-line bg-surface p-6 md:grid-cols-3 md:p-8">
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
      <Suspense fallback={<p className="mt-8 text-text-muted">Loading listings…</p>}>
        <Listings searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
