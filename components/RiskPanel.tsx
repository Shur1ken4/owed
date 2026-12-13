/**
 * Buyer's "size the position" panel (track lens: are the numbers right, and is the risk visible?).
 * Server component: live Outlook (CoinGecko prices, GeckoTerminal pools) → mark, model, scenarios, exit depth, break-even.
 */
import type { ReactNode } from "react";
import { usd } from "@/lib/format";
import { getOutlook } from "@/lib/pricing/outlook";
import { riskFromOutlook, type ClaimRisk } from "@/lib/pricing/position";
import { concentrationText, flowText } from "./MarketRisk";
import { CoinGeckoAttribution, GeckoTerminalAttribution, StatusPill } from "./ui";

const c = (rate: number | null) => (rate === null ? "—" : `${(rate * 100).toFixed(rate < 0.1 ? 1 : 0)}¢`);
const pctOf = (x: number) => `${(x * 100).toFixed(x < 0.1 ? 1 : 0)}%`;
const signed = (n: number | null) => (n === null ? "—" : `${n >= 0 ? "+" : "−"}${usd(Math.abs(n))}`);

const TONE = { mint: "text-mint", coral: "text-coral", amber: "text-amber" } as const;

function Row({ label, value, note, tone }: { label: ReactNode; value: ReactNode; note?: ReactNode; tone?: "mint" | "coral" | "amber" }) {
  return (
    <div className="flex flex-wrap items-baseline gap-x-3 border-b border-ink/10 py-3">
      <span className="text-sm text-text-muted">{label}</span>
      <span aria-hidden className="mb-1 hidden flex-1 border-b border-dotted border-ink/20 sm:block" />
      <span className={`font-display text-xl tabular-nums ${tone ? TONE[tone] : ""}`}>{value}</span>
      {note && <p className="basis-full text-xs text-text-faint">{note}</p>}
    </div>
  );
}

export function RiskRows({ r, owned, extra }: { r: ClaimRisk; owned?: boolean; extra?: ReactNode }) {
  const pnl = (n: number | null) => (n === null ? undefined : n >= 0 ? "mint" : "coral");
  return (
    <div className="border-t-2 border-ink">
      {r.costUsd !== null && <Row label={owned ? "You paid" : "Your cost (ask + 2% fee)"} value={usd(r.costUsd)} note={`Break-even: recovery of ${c(r.breakEvenRate)} per $1 of claim.`} />}
      <Row
        label={<span className="inline-flex items-center gap-2">Market value <StatusPill kind="verified">Live</StatusPill></span>}
        value={r.markUsd === null ? "No market" : usd(r.markUsd)}
        note={r.marketRate === null ? "No recovery token trades for this incident, so there is no market price." : `Recovery token trades at ${c(r.marketRate)} per $1 of claim.${r.pnlAtMarketUsd !== null ? ` P&L at market: ${signed(r.pnlAtMarketUsd)}.` : ""}`}
        tone={pnl(r.pnlAtMarketUsd)}
      />
      <Row
        label={<span className="inline-flex items-center gap-2">Owed&apos;s model value <StatusPill kind="estimate" /></span>}
        value={usd(r.modelUsd)}
        note={`${c(r.fairRate)} per $1: recovered + pledged + frozen + stolen funds still visible, weighted by stated assumptions.${r.pnlAtModelUsd !== null ? ` P&L at model: ${signed(r.pnlAtModelUsd)}.` : ""}`}
        tone={pnl(r.pnlAtModelUsd)}
      />
      <Row
        label={<span className="inline-flex items-center gap-2">Recovery scenarios <StatusPill kind="assumption" /></span>}
        value={`${usd(r.lowUsd)} – ${usd(r.highUsd)}`}
        note={<>Nothing more recovered ({c(r.lowRate)}) to everything visible recovered ({c(r.highRate)}).{r.pnlRangeUsd && <> P&L range: {signed(r.pnlRangeUsd.low)} to {signed(r.pnlRangeUsd.high)}.</>} Already paid back: {c(r.recoveredRate)} per $1.</>}
      />
      <Row
        label="Exit today on DEX"
        value={r.dexExitUsd === null ? "No exit" : usd(r.dexExitUsd)}
        note={r.dexExitUsd === null ? "Only the claims board or Owed's pool can take this claim." : `${(r.priceImpactPct ?? 0).toFixed(1)}% price impact selling the claim's recovery tokens; active pool liquidity ${usd(r.liquidityUsd ?? 0)}.${r.exitDepth === "thin" ? " Thin: large positions can't exit at the screen price." : ""}`}
        tone={r.exitDepth === "thin" ? "amber" : undefined}
      />
      {r.belief && r.belief.marketShare !== null && (
        <Row
          label={<span className="inline-flex items-center gap-2">Market vs model <StatusPill kind="assumption" /></span>}
          value={`${pctOf(r.belief.marketShare)} vs ${pctOf(r.belief.modelShare)}`}
          note={`Of the ${usd(r.belief.outstandingUsd, { compact: true })} not paid back yet (pledged, frozen, still in attacker wallets), today's market price implies ${pctOf(r.belief.marketShare)} comes back; Owed's model assumes ${pctOf(r.belief.modelShare)}. That gap is the trade: if you think more will be paid than the market does, the claim is cheap. If not, the market is right.`}
          tone="amber"
        />
      )}
      {extra}
      <p className="mt-3 text-sm text-text">{r.verdict}</p>
    </div>
  );
}

export async function RiskPanel({ hackId, claimUsd, costUsd, owned }: { hackId: string; claimUsd: number; costUsd: number | null; owned?: boolean }) {
  const p = getOutlook(hackId);
  const o = p ? await p.catch(() => null) : null;
  if (!o) return <p className="text-sm text-text-muted">Risk data unavailable right now (CoinGecko could not be reached). No numbers are shown rather than guessed.</p>;
  const r = riskFromOutlook(o, claimUsd, costUsd);
  return (
    <div>
      <RiskRows
        r={r}
        owned={owned}
        extra={
          o.recoveryToken && (
            <>
              {o.recoveryToken.concentration && (
                <Row
                  label="Holder concentration"
                  value={`${o.recoveryToken.concentration.top10Pct.toFixed(0)}% in top ${o.recoveryToken.concentration.holdersCounted}`}
                  note={concentrationText(o.recoveryToken)}
                  tone={o.recoveryToken.concentration.level === "high" ? "coral" : o.recoveryToken.concentration.level === "medium" ? "amber" : undefined}
                />
              )}
              {o.recoveryToken.flow && (
                <Row
                  label="Last-24h flow"
                  value={signed(o.recoveryToken.flow.netUsd)}
                  note={flowText(o.recoveryToken)}
                  tone={o.recoveryToken.flow.netUsd < 0 ? "coral" : "mint"}
                />
              )}
            </>
          )
        }
      />
      <CoinGeckoAttribution time={o.generatedAt} className="mt-3" />
      {o.recoveryToken && <GeckoTerminalAttribution time={o.generatedAt} />}
      <p className="mt-1 text-xs text-text-faint">Estimates and scenarios are not financial advice.</p>
    </div>
  );
}
