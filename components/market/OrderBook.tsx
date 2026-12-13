import Link from "next/link";
import type { ReactNode } from "react";
import { ExtLink, StatusPill } from "@/components/ui";
import { ago, cents, usd } from "@/lib/format";
import type { Book } from "@/lib/market/book";
import type { TimedFill } from "@/lib/market/data";
import { explorerTx } from "@/lib/solana/config";

const th = "px-3 py-2 text-left text-xs font-medium text-text-muted";
const td = "px-3 py-2 tabular-nums";

/** Depth bar behind a row: wider = more claim on offer at that price. */
const bar = (share: number, cls: string) => <span aria-hidden className={`absolute inset-y-0 right-0 ${cls}`} style={{ width: `${Math.max(4, Math.min(100, share * 100))}%` }} />;

export function OrderBook({ book, referenceRate, refLabel, emptyBids, emptyAsks }: { book: Book; referenceRate: number | null; refLabel: string | null; emptyBids: ReactNode; emptyAsks: ReactNode }) {
  const maxAsk = Math.max(1, ...book.asks.map((a) => a.claimUsd));
  const maxBid = Math.max(1, ...book.bids.map((b) => b.sizeUsd));
  return (
    <div>
      <div className="grid gap-4 md:grid-cols-2">
        <section aria-labelledby="bids-h" className="overflow-hidden rounded-2xl border border-line">
          <header className="flex items-baseline justify-between gap-2 border-b border-line bg-surface-2 px-3 py-2">
            <h3 id="bids-h" className="font-medium">Bids <span className="text-sm font-normal text-text-muted">· Owed pool, firm and instant</span></h3>
          </header>
          {book.bids.length === 0 ? (
            <div className="p-4 text-sm text-text-muted">{emptyBids}</div>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr><th scope="col" className={th}>Price per $1</th><th scope="col" className={th}>Claim size</th><th scope="col" className={`${th} text-right`}>Owed pays</th></tr>
              </thead>
              <tbody>
                {book.bids.map((b) => (
                  <tr key={b.sizeUsd} className="relative border-t border-line">
                    <td className={`${td} font-medium text-mint`}>{cents(b.rate)}</td>
                    <td className={td}>{usd(b.sizeUsd)}</td>
                    <td className={`${td} relative text-right`}>
                      {bar(b.sizeUsd / maxBid, "bg-mint/10")}
                      <span className="relative">{usd(b.bidUsd)}{b.limitedBy === "cap" && <span className="ml-1 text-xs text-text-faint">(cap)</span>}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
        <section aria-labelledby="asks-h" className="overflow-hidden rounded-2xl border border-line">
          <header className="flex items-baseline justify-between gap-2 border-b border-line bg-surface-2 px-3 py-2">
            <h3 id="asks-h" className="font-medium">Asks <span className="text-sm font-normal text-text-muted">· victims&apos; listings</span></h3>
          </header>
          {book.asks.length === 0 ? (
            <div className="p-4 text-sm text-text-muted">{emptyAsks}</div>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr><th scope="col" className={th}>Price per $1</th><th scope="col" className={th}>Claim size</th><th scope="col" className={`${th} text-right`}>Ask</th></tr>
              </thead>
              <tbody>
                {book.asks.map((a) => (
                  <tr key={a.claimId} className="border-t border-line">
                    <td className={`${td} font-medium text-coral`}>{cents(a.rate)}</td>
                    <td className={td}><Link className="text-violet hover:underline" href={`/claim/${a.claimId}`}>{usd(a.claimUsd)}</Link></td>
                    <td className={`${td} relative text-right`}>
                      {bar(a.claimUsd / maxAsk, "bg-coral/10")}
                      <span className="relative">{usd(a.askUsd)}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      </div>
      <p className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm text-text-muted">
        <span>Spread: <strong className="text-text tabular-nums">{book.spreadRate === null ? "—" : cents(Math.abs(book.spreadRate))}</strong>{book.spreadRate !== null && book.spreadRate < 0 && " (an ask is below Owed's bid)"}</span>
        {referenceRate !== null && refLabel && <span>Reference: <strong className="text-text tabular-nums">{cents(referenceRate)}</strong> {refLabel}</span>}
        <span>On offer: <strong className="text-text tabular-nums">{usd(book.askDepthUsd)}</strong> of claims</span>
      </p>
    </div>
  );
}

export function Fills({ fills }: { fills: TimedFill[] }) {
  if (fills.length === 0) return <p className="text-sm text-text-muted">No trades yet in this market.</p>;
  return (
    <div className="overflow-x-auto rounded-2xl border border-line">
      <table className="w-full min-w-[520px] text-sm">
        <thead className="bg-surface-2">
          <tr><th scope="col" className={th}>When</th><th scope="col" className={th}>Trade</th><th scope="col" className={th}>Price per $1</th><th scope="col" className={th}>Claim</th><th scope="col" className={`${th} text-right`}>Paid</th><th scope="col" className={th}>Tx</th></tr>
        </thead>
        <tbody>
          {fills.map((f) => (
            <tr key={f.signature} className="border-t border-line">
              <td className={`${td} whitespace-nowrap text-text-muted`}>{f.at ? ago(new Date(f.at).toISOString()) : "—"}</td>
              <td className={`${td} whitespace-nowrap`}>{f.kind === "pool" ? <StatusPill kind="verified">Sold to Owed pool</StatusPill> : <StatusPill kind="neutral">Bought on the board</StatusPill>}</td>
              <td className={`${td} font-medium`}>{cents(f.rate)}</td>
              <td className={td}><Link className="text-violet hover:underline" href={`/claim/${f.claimId}`}>{usd(f.claimUsd)}</Link></td>
              <td className={`${td} text-right`}>{usd(f.paidUsd)}</td>
              <td className={td}><ExtLink href={explorerTx(f.signature)}>{f.signature.slice(0, 6)}…</ExtLink></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
