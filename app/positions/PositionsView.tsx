"use client";
/** Positions book: your board purchases, or Owed pool's book, marked to the live market and Owed's model. */
import { useWallet } from "@solana/wallet-adapter-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { CoinGeckoAttribution, GeckoTerminalAttribution, StatusPill } from "@/components/ui";
import { WalletButton } from "@/components/WalletButton";
import type { Book } from "@/lib/claims/positions";
import { usd } from "@/lib/format";

const signed = (n: number | null) => (n === null ? "—" : `${n >= 0 ? "+" : "−"}${usd(Math.abs(n))}`);
const tone = (n: number | null) => (n === null ? "" : n >= 0 ? "text-mint" : "text-coral");
const cents = (r: number | null) => (r === null ? "—" : `${(r * 100).toFixed(r < 0.1 ? 1 : 0)}¢`);

function Stat({ label, value, sub, cls }: { label: string; value: string; sub?: string; cls?: string }) {
  return (
    <div className="border-t border-ink/10 pt-3">
      <div className="text-xs text-text-muted">{label}</div>
      <div className={`font-display text-2xl tabular-nums ${cls ?? ""}`}>{value}</div>
      {sub && <div className="text-xs text-text-faint">{sub}</div>}
    </div>
  );
}

export function PositionsView() {
  const { publicKey } = useWallet();
  const wallet = publicKey?.toBase58() ?? null;
  const [tab, setTab] = useState<"mine" | "owed">("mine");
  const [book, setBook] = useState<Book | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const url = tab === "owed" ? "/api/positions?book=owed" : wallet ? `/api/positions?wallet=${wallet}` : null;
  useEffect(() => {
    if (!url) return;
    let live = true;
    Promise.resolve()
      .then(() => { if (live) { setLoading(true); setError(null); } return fetch(url); })
      .then(async (r) => {
        const b = await r.json();
        if (!r.ok) throw new Error(b.error ?? `Request failed (${r.status})`);
        if (live) setBook(b as Book);
      })
      .catch((e: Error) => live && setError(e.message))
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, [url]);

  const t = book?.totals;
  const pnlMarket = t && t.marketUsd !== null ? Math.round((t.marketUsd - t.costUsd) * 100) / 100 : null;
  const pnlModel = t ? Math.round((t.modelUsd - t.costUsd) * 100) / 100 : null;

  return (
    <div>
      <div role="tablist" aria-label="Which book" className="mb-8 inline-flex rounded-full border border-ink/15 p-1 text-sm">
        {(["mine", "owed"] as const).map((k) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => { setBook(null); setTab(k); }} className={`rounded-full px-4 py-1.5 ${tab === k ? "bg-ink text-paper" : "text-text-muted hover:text-text"}`}>
            {k === "mine" ? "My positions" : "Owed pool's book"}
          </button>
        ))}
      </div>

      {tab === "mine" && !wallet && (
        <div className="max-w-md">
          <p className="mb-4 text-text-muted">Connect the wallet you buy claims with.</p>
          <WalletButton big />
        </div>
      )}
      {tab === "owed" && <p className="mb-6 max-w-2xl text-sm text-text-muted">The treasury view: every claim Owed&apos;s pool bought instantly from a victim, what it paid, and what the book is worth now.</p>}
      {loading && <p className="text-sm text-text-muted">Marking positions with CoinGecko data…</p>}
      {error && <p role="alert" className="border-l-2 border-coral py-1 pl-4 text-sm text-coral">{error}</p>}

      {book && t && !loading && (
        t.count === 0 ? (
          <p className="text-text-muted">
            {tab === "mine" ? <>No positions yet. <Link href="/board" className="text-violet hover:underline">Buy a claim on the board</Link> and it shows up here.</> : "Owed's pool holds no claims yet."}
          </p>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3 lg:grid-cols-6">
              <Stat label="Positions" value={String(t.count)} sub={`${usd(t.claimUsd)} of claims`} />
              <Stat label="Cost" value={usd(t.costUsd)} sub={t.claimUsd ? `${cents(t.costUsd / t.claimUsd)} per $1` : undefined} />
              <Stat label="Market value (live)" value={t.marketUsd === null ? "Mixed" : usd(t.marketUsd)} sub={t.marketUsd === null ? "Some claims have no market" : undefined} />
              <Stat label="P&L at market" value={signed(pnlMarket)} cls={tone(pnlMarket)} />
              <Stat label="P&L at Owed's model" value={signed(pnlModel)} cls={tone(pnlModel)} sub="Estimate" />
              <Stat label="Recovery scenarios" value={`${usd(t.lowUsd)} – ${usd(t.highUsd)}`} sub="Nothing more → everything visible" />
            </div>
            {t.unpriced > 0 && <p className="mt-3 text-sm text-amber">{t.unpriced} position(s) couldn&apos;t be priced right now and are left out of the totals.</p>}

            <div className="mt-8 overflow-x-auto border-t-2 border-ink">
              <table className="w-full min-w-[860px] text-left text-sm tabular-nums">
                <thead className="text-xs text-text-muted">
                  <tr>
                    <th scope="col" className="py-2 pr-4 font-medium">Claim</th>
                    <th scope="col" className="py-2 pr-4 text-right font-medium">Claim size</th>
                    <th scope="col" className="py-2 pr-4 text-right font-medium">Cost</th>
                    <th scope="col" className="py-2 pr-4 text-right font-medium">Break-even</th>
                    <th scope="col" className="py-2 pr-4 text-right font-medium">Market value</th>
                    <th scope="col" className="py-2 pr-4 text-right font-medium">P&amp;L at market</th>
                    <th scope="col" className="py-2 pr-4 text-right font-medium">Model value <StatusPill kind="estimate" /></th>
                    <th scope="col" className="py-2 text-right font-medium">DEX exit today</th>
                  </tr>
                </thead>
                <tbody>
                  {book.positions.map((p) => {
                    const r = p.risk;
                    return (
                      <tr key={p.id} className="border-t border-ink/10 align-top">
                        <td className="py-3 pr-4">
                          <Link href={`/claim/${p.id}`} className="font-mono text-violet hover:underline">{p.id}</Link>
                          <div className="text-xs text-text-muted">{p.hackName}{p.demo ? " · demo" : ""} · {p.acquiredVia === "board" ? "bought on board" : "instant sale"}</div>
                        </td>
                        {r ? (
                          <>
                            <td className="py-3 pr-4 text-right">{usd(r.claimUsd)}</td>
                            <td className="py-3 pr-4 text-right">{usd(r.costUsd)}</td>
                            <td className="py-3 pr-4 text-right">{cents(r.breakEvenRate)}</td>
                            <td className="py-3 pr-4 text-right">{r.markUsd === null ? "No market" : usd(r.markUsd)}</td>
                            <td className={`py-3 pr-4 text-right ${tone(r.pnlAtMarketUsd)}`}>{signed(r.pnlAtMarketUsd)}</td>
                            <td className="py-3 pr-4 text-right">{usd(r.modelUsd)}</td>
                            <td className={`py-3 text-right ${r.exitDepth === "thin" ? "text-amber" : ""}`}>{r.dexExitUsd === null ? "No exit" : `${usd(r.dexExitUsd)} (${(r.priceImpactPct ?? 0).toFixed(0)}% impact)`}</td>
                          </>
                        ) : (
                          <td colSpan={7} className="py-3 text-text-faint">Unavailable (live data could not be loaded)</td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <CoinGeckoAttribution time={book.generatedAt} className="mt-4" />
            <GeckoTerminalAttribution time={book.generatedAt} />
            <p className="mt-1 text-xs text-text-faint">Market value = claim × recovery-token price per $1 (live). Model value and scenarios are Owed&apos;s estimates. Devnet demo, test USDC. Not financial advice.</p>
          </>
        )
      )}
    </div>
  );
}
