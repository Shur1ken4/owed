import { io } from "next/cache";
import Link from "next/link";
import { Suspense } from "react";
import { Ticket } from "@/components/Ticket";
import { CoinGeckoAttribution, StatusPill } from "@/components/ui";
import { publicClaim, type PublicClaim } from "@/lib/claims/public";
import { listClaims } from "@/lib/claims/store";
import { usd, utcDate } from "@/lib/format";
import { HACKS } from "@/lib/hacks";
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
        <div className="mt-8 rounded-[20px] border border-dashed border-line p-10 text-center">
          <p className="font-display text-xl font-bold">No claims for sale{hack || pqOnly ? " with these filters" : " right now"}.</p>
          <p className="mt-2 text-text-muted">Hack victims list claims here from the <Link className="text-violet hover:underline" href="/claim/new">claim flow</Link> (&ldquo;List it instead&rdquo;).</p>
        </div>
      ) : (
        <ul className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {rows.map((r) => (
            <li key={r.id} className="flex flex-col gap-3">
              <Link href={`/claim/${r.id}`} className="block rounded-[20px] focus-visible:outline-2 focus-visible:outline-violet">
                <Ticket hackName={`${r.hackName} hack`} date={utcDate(r.hackDate)} chain={r.chain} claimId={r.id} loss={usd(r.claimUsd)} offerLabel="Asking price" offer={usd(r.askUsd)} pqSigned={r.pqSigned} caption={r.demo ? "Demo claim" : "Claim"} />
              </Link>
              <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-sm text-text-muted">
                <span>Owed fair value {usd(r.fairValueUsd)} <StatusPill kind="estimate" /></span>
                {r.discountPct !== null && <span className={r.discountPct >= 0 ? "text-mint" : "text-amber"}>{r.discountPct >= 0 ? `${r.discountPct.toFixed(1)}% below` : `${Math.abs(r.discountPct).toFixed(1)}% above`} fair value</span>}
              </div>
              <Link href={`/claim/${r.id}`} className="inline-flex h-12 items-center justify-center rounded-[14px] bg-violet px-5 font-semibold text-ink hover:bg-[#b9a2fb] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet">Buy claim</Link>
            </li>
          ))}
        </ul>
      )}
      {recent.length > 0 && (
        <section className="mt-12">
          <h2 className="font-display text-xl font-bold">Recently bought</h2>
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
    <main id="main" className="mx-auto w-full max-w-[1200px] px-4 py-10 sm:px-6">
      <h1 className="font-display text-[32px] font-bold sm:text-[44px]">Claims board</h1>
      <p className="mt-3 max-w-2xl text-text-muted">
        Hack victims selling their claims. Each loss is verified on-chain and priced at the moment of the hack with CoinGecko data; buy one and
        the payment and the claim token move in a single Solana transaction. Devnet demo: test USDC only. Not financial advice.
      </p>
      <CoinGeckoAttribution className="mt-2" />
      <Suspense fallback={<p className="mt-8 text-text-muted">Loading listings…</p>}>
        <Listings searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
