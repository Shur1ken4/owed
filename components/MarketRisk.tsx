/**
 * Recovery-token market risk, from CoinGecko on-chain data (top holders + last-24h pool trades).
 * Shown on the Recovery Outlook and in every claim's risk panel. Renders nothing when CoinGecko returned nothing.
 */
import { usd } from "@/lib/format";
import type { Outlook } from "@/lib/pricing/outlook";
import { StatusPill } from "./ui";

type RT = NonNullable<Outlook["recoveryToken"]>;
const pct = (n: number) => `${n.toFixed(n < 10 ? 1 : 0)}%`;
const LEVEL = { high: "text-coral", medium: "text-amber", low: "text-mint" } as const;

export function concentrationText(rt: RT): string | null {
  const c = rt.concentration;
  if (!c) return null;
  const why =
    c.level === "high"
      ? `A few wallets selling could push the ${rt.symbol} price, and every claim marked to it, down fast.`
      : c.level === "medium"
        ? "Moderately concentrated: watch the biggest holders."
        : "Spread out: no single wallet dominates the market.";
  return `Top ${c.holdersCounted} wallets hold ${pct(c.top10Pct)} of ${rt.symbol} (largest: ${pct(c.top1Pct)}). ${why}`;
}

export function flowText(rt: RT): string | null {
  const f = rt.flow;
  if (!f) return null;
  const dir = f.netUsd < 0 ? `net selling of ${usd(-f.netUsd)}` : f.netUsd > 0 ? `net buying of ${usd(f.netUsd)}` : "balanced";
  return `Last ${f.trades} trades on ${f.poolName}: ${usd(f.sellsUsd)} sold vs ${usd(f.buysUsd)} bought (${dir}); largest single sell ${usd(f.largestSellUsd)}.`;
}

/** Compact block for the Recovery Outlook card. */
export function MarketRiskBlock({ rt }: { rt: RT }) {
  const c = concentrationText(rt);
  const f = flowText(rt);
  if (!c && !f) return null;
  return (
    <div className="mt-5 grid gap-3 sm:grid-cols-2">
      {rt.concentration && c && (
        <div className="rounded-xl border border-line p-4">
          <p className="flex items-center justify-between text-xs text-text-muted">
            Holder concentration <span className={`font-semibold uppercase ${LEVEL[rt.concentration.level]}`}>{rt.concentration.level} risk</span>
          </p>
          <p className={`mt-1 font-display text-2xl tabular-nums ${LEVEL[rt.concentration.level]}`}>{pct(rt.concentration.top10Pct)}</p>
          <p className="mt-1 text-xs text-text-faint">{c}</p>
        </div>
      )}
      {rt.flow && f && (
        <div className="rounded-xl border border-line p-4">
          <p className="flex items-center justify-between text-xs text-text-muted">
            Last-24h flow <StatusPill kind="verified">Live</StatusPill>
          </p>
          <p className={`mt-1 font-display text-2xl tabular-nums ${rt.flow.netUsd < 0 ? "text-coral" : "text-mint"}`}>
            {rt.flow.netUsd < 0 ? "−" : "+"}
            {usd(Math.abs(rt.flow.netUsd))}
          </p>
          <p className="mt-1 text-xs text-text-faint">{f}</p>
        </div>
      )}
    </div>
  );
}
