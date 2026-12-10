import { io } from "next/cache";
import Link from "next/link";
import { Suspense } from "react";
import { AddressMono } from "@/components/AddressMono";
import { RiskPanel } from "@/components/RiskPanel";
import { Ticket } from "@/components/Ticket";
import { VoidTicket } from "@/components/VoidTicket";
import { Card, CardTitle, CoinGeckoAttribution, ExtLink, StatusPill } from "@/components/ui";
import { publicClaim } from "@/lib/claims/public";
import { getClaim } from "@/lib/claims/store";
import { usd, utcDate } from "@/lib/format";
import { buyerTotalUsd } from "@/lib/pricing/fee";
import { appUrl, blinkUrl } from "@/lib/http/actions";
import { reconcileListing } from "@/lib/solana/market";
import { ClaimActions } from "./ClaimActions";

const STATUS: Record<string, string> = {
  open: "Held by the claimant",
  pending: "Sale to Owed in progress",
  sold: "Sold to Owed",
  listing: "Being listed",
  listed: "For sale",
  bought: "Bought by another wallet",
};
const tx = (s: string) => `https://explorer.solana.com/tx/${s}?cluster=devnet`;

async function Body({ params }: { params: Promise<{ id: string }> }) {
  await io(); // claim state changes at runtime
  const { id } = await params;
  const found = /^OWED-\d{4,}$/.test(id) ? await getClaim(id) : undefined;
  if (!found) {
    return (
      <VoidTicket code={id.slice(0, 40)} title="Claim not found" primary={{ href: "/board", label: "See the claims board" }} secondary={{ href: "/", label: "Incidents" }}>
        No claim with this id. Claim ids look like OWED-0012.
      </VoidTicket>
    );
  }
  const c = await reconcileListing(found).catch(() => found);
  const p = await publicClaim(c);
  const base = appUrl();
  return (
    <div className="grid grid-cols-1 gap-6 py-10 lg:grid-cols-[1fr_1fr] [&>*]:min-w-0">
      <div className="space-y-6">
        <div>
          <Link href="/board" className="text-sm text-violet hover:underline">← Claims board</Link>
          <h1 className="mt-2 t-h1">{p.hackName} hack claim</h1>
          <div className="mt-2 flex flex-wrap gap-2">
            <StatusPill kind={p.status === "listed" ? "verified" : "neutral"}>{STATUS[p.status]}</StatusPill>
            {p.demo && <StatusPill kind="unverified">Demo claim (real public victim&apos;s loss)</StatusPill>}
            <StatusPill kind="devnet">Devnet · test USDC</StatusPill>
          </div>
        </div>
        <Ticket
          hackName={`${p.hackName} hack`}
          date={utcDate(p.hackDate)}
          chain={p.chain}
          claimId={p.id}
          loss={usd(p.claimUsd)}
          offerLabel={p.askUsd !== null ? "Asking price" : p.status === "sold" ? "Owed paid" : "Owed's instant offer"}
          offer={usd(p.askUsd ?? p.owedBidUsd)}
          pqSigned={p.pqSigned}
          paid={p.status === "sold" || p.status === "bought"}
          caption={p.demo ? "Demo claim" : "Claim"}
        />
        <Suspense fallback={null}>
          <ClaimActions
            claim={{ id: p.id, status: p.status, seller: p.seller, claimUsd: p.claimUsd, askUsd: p.askUsd, owedBidUsd: p.owedBidUsd, fairValueUsd: p.fairValueUsd, hackName: p.hackName }}
            blinkUrl={blinkUrl(base, p.id)}
            actionUrl={`/api/actions/claim/${p.id}`}
          />
        </Suspense>
      </div>
      <div className="space-y-6">
        <Card>
          <CardTitle aside={<span className="text-xs text-text-muted">Live</span>}>Size this position</CardTitle>
          <p className="-mt-2 mb-4 text-sm text-text-muted">
            {p.status === "listed" ? "If you buy at the asking price:" : p.status === "sold" ? "Owed's position (what Owed paid):" : p.status === "bought" ? "The buyer's position (ask + 2% fee):" : "This claim is not listed, so there is no cost yet."}
          </p>
          <Suspense fallback={<p className="text-sm text-text-muted">Pricing with CoinGecko…</p>}>
            <RiskPanel
              hackId={p.hackId}
              claimUsd={p.claimUsd}
              costUsd={(p.status === "listed" || p.status === "bought") && p.askUsd !== null ? buyerTotalUsd(p.askUsd) : p.status === "sold" ? p.owedBidUsd : null}
            />
          </Suspense>
        </Card>
        <Card>
          <CardTitle>The numbers</CardTitle>
          <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-3 text-sm">
            <dt className="text-text-muted">Verified claim</dt><dd className="t-h3 text-coral">{usd(p.claimUsd)}</dd>
            {p.askUsd !== null && (<><dt className="text-text-muted">Asking price</dt><dd className="t-h3 text-mint">{usd(p.askUsd)}</dd></>)}
            <dt className="text-text-muted">Owed&apos;s fair value <StatusPill kind="estimate" /></dt>
            <dd>{usd(p.fairValueUsd)}{p.discountPct !== null && <span className="text-text-muted"> · ask is {p.discountPct >= 0 ? `${p.discountPct.toFixed(1)}% below` : `${Math.abs(p.discountPct).toFixed(1)}% above`} it</span>}</dd>
            <dt className="text-text-muted">Owed&apos;s instant offer</dt><dd>{usd(p.owedBidUsd)}</dd>
            <dt className="text-text-muted">Seller</dt><dd><AddressMono address={p.seller} /></dd>
            {p.buyer && (<><dt className="text-text-muted">Buyer</dt><dd><AddressMono address={p.buyer} /></dd></>)}
          </dl>
          <p className="mt-4 text-xs text-text-muted">Fair value = verified claim × Owed&apos;s expected recovery rate when the claim was minted (an estimate built from CoinGecko prices and the incident&apos;s recovery data, not a promise). Not financial advice.</p>
          <CoinGeckoAttribution className="mt-2" />
        </Card>
        <Card>
          <CardTitle>Proof</CardTitle>
          <ul className="space-y-2 text-sm">
            {p.passportId && (
              <li>Claim Passport{p.pqSigned ? " (post-quantum signed" + (p.anchored ? ", recorded on Solana)" : ")") : ""}: <Link className="text-violet hover:underline" href={`/verify/${p.passportId}`}>Verify {p.passportId}</Link></li>
            )}
            {p.escrowSignature && <li>Listed (claim token into Owed&apos;s escrow): <ExtLink href={tx(p.escrowSignature)}>View tx</ExtLink></li>}
            {p.buySignature && p.buySignature !== "reconciled-from-chain" && <li>Bought (payment and claim token, one transaction): <ExtLink href={tx(p.buySignature)}>View tx</ExtLink></li>}
            <li>Incident: <Link className="text-violet hover:underline" href={`/hack/${p.hackId}`}>{p.hackName} recovery outlook</Link></li>
          </ul>
        </Card>
      </div>
    </div>
  );
}

export default function Page({ params }: PageProps<"/claim/[id]">) {
  return (
    <main id="main" className="mx-auto w-full max-w-[1200px] px-4 sm:px-6">
      <Suspense fallback={<p className="py-10 text-text-muted">Loading claim…</p>}>
        <Body params={params} />
      </Suspense>
    </main>
  );
}
