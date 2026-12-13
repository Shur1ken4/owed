/**
 * Buyer-side numbers for one claim: what the market marks it at, what Owed's model says, how deep the exit is,
 * and (if you own it) your P&L. Pure maths + one adapter from the live Outlook (CoinGecko/GeckoTerminal data).
 */
import { DEFAULT_ASSUMPTIONS } from "./bid";
import { quote, type Outlook } from "./outlook";

/**
 * What the market believes vs what Owed's model assumes, about the money NOT yet paid back
 * (pledged + frozen + still in attacker wallets). Solves  market_rate · total = recovered + x · outstanding  for x.
 * If the market prices at or below what's already been paid back, x = 0 (it expects nothing more, or a long delay).
 */
export function impliedRecovery(i: { marketRate: number | null; totalLossUsd: number; recoveredUsd: number; pledgedUsd: number; frozenUsd: number; stolenNowUsd: number }) {
  const outstandingUsd = i.pledgedUsd + i.frozenUsd + i.stolenNowUsd;
  if (outstandingUsd <= 0 || !(i.totalLossUsd > 0)) return null;
  const a = DEFAULT_ASSUMPTIONS;
  const modelShare = (a.pPledges * i.pledgedUsd + a.pFrozen * i.frozenUsd + a.pFunds * i.stolenNowUsd) / outstandingUsd;
  const marketShare = i.marketRate === null ? null : Math.min(1, Math.max(0, (i.marketRate * i.totalLossUsd - i.recoveredUsd) / outstandingUsd));
  return { outstandingUsd, marketShare, modelShare };
}

export interface RiskInputs {
  claimUsd: number;
  costUsd: number | null; // what the buyer paid (ask + fee) or would pay; null = not priced
  marketRate: number | null; // recovery-token price per $1 of claim (CoinGecko onchain); null = no market
  fairRate: number; // Owed's model (blend of expected recovery and market)
  lowRate: number; // nothing more is recovered
  highRate: number; // everything visible is recovered
  recoveredRate: number; // already paid back / total hack loss
  dexExitUsd: number | null; // what selling the claim's recovery tokens on DEX would return now
  priceImpactPct: number | null;
  liquidityUsd: number | null; // active pool liquidity of the recovery token
  /** Share of the outstanding money (pledged + frozen + stolen) the market vs Owed's model expects back. */
  belief?: ReturnType<typeof impliedRecovery>;
}

export interface ClaimRisk extends RiskInputs {
  markUsd: number | null; // claim × market rate (mark-to-market)
  modelUsd: number;
  lowUsd: number;
  highUsd: number;
  breakEvenRate: number | null; // recovery per $1 needed to get your money back
  pnlAtMarketUsd: number | null;
  pnlAtModelUsd: number | null;
  pnlRangeUsd: { low: number; high: number } | null;
  exitDepth: "none" | "thin" | "ok"; // can the claim be exited on DEX at a fair price?
  verdict: string; // one plain sentence
}

const r2 = (n: number) => Math.round(n * 100) / 100;
const usdPlain = (n: number) => "$" + n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function claimRisk(i: RiskInputs): ClaimRisk {
  const markUsd = i.marketRate === null ? null : r2(i.claimUsd * i.marketRate);
  const modelUsd = r2(i.claimUsd * i.fairRate);
  const lowUsd = r2(i.claimUsd * i.lowRate);
  const highUsd = r2(i.claimUsd * i.highRate);
  const cost = i.costUsd;
  const breakEvenRate = cost === null || i.claimUsd <= 0 ? null : cost / i.claimUsd;
  const exitDepth = i.dexExitUsd === null ? "none" : (i.priceImpactPct ?? 100) > 10 ? "thin" : "ok";
  let verdict: string;
  if (cost === null) verdict = "Not priced.";
  else if (markUsd !== null && cost <= markUsd)
    verdict =
      i.dexExitUsd !== null && i.dexExitUsd < cost
        ? `Priced below the market mark, but the pools are thin: selling on DEX today would return ${usdPlain(i.dexExitUsd)}, less than your ${usdPlain(cost)} cost. A position to hold for the recovery, not to flip.`
        : "Priced at or below the market, and the DEX could absorb it: you could exit near cost today.";
  else if (cost > highUsd) verdict = "Costs more than even a full recovery would pay back.";
  else if (cost > modelUsd) verdict = "Costs more than Owed's model value: you need an above-model recovery to profit.";
  else verdict = `Profits if recovery beats ${((breakEvenRate ?? 0) * 100).toFixed(1)}¢ per $1. The market says ${i.marketRate === null ? "nothing (no market)" : `${(i.marketRate * 100).toFixed(1)}¢`}.`;
  return {
    ...i,
    markUsd,
    modelUsd,
    lowUsd,
    highUsd,
    breakEvenRate,
    pnlAtMarketUsd: cost === null || markUsd === null ? null : r2(markUsd - cost),
    pnlAtModelUsd: cost === null ? null : r2(modelUsd - cost),
    pnlRangeUsd: cost === null ? null : { low: r2(lowUsd - cost), high: r2(highUsd - cost) },
    exitDepth,
    verdict,
  };
}

/** Live adapter: one claim's risk from the incident's Outlook. */
export function riskFromOutlook(o: Outlook, claimUsd: number, costUsd: number | null): ClaimRisk {
  const q = quote(o, claimUsd, Number.MAX_SAFE_INTEGER);
  return claimRisk({
    claimUsd,
    costUsd,
    marketRate: q.owed.marketRate,
    fairRate: q.owed.fairRate,
    lowRate: q.owed.holdRange.lowRate,
    highRate: q.owed.holdRange.highRate,
    recoveredRate: o.hack.totalLossUsd > 0 ? o.recovery.recoveredUsd / o.hack.totalLossUsd : 0,
    dexExitUsd: q.dex?.proceedsUsd ?? null,
    priceImpactPct: q.dex?.priceImpactPct ?? null,
    liquidityUsd: o.recoveryToken?.liquidityUsd ?? null,
    belief: impliedRecovery({
      marketRate: q.owed.marketRate,
      totalLossUsd: o.hack.totalLossUsd,
      recoveredUsd: o.recovery.recoveredUsd,
      pledgedUsd: o.recovery.pledgedUsd,
      frozenUsd: o.recovery.frozenUsd,
      stolenNowUsd: o.stolenCountedUsd ?? 0,
    }),
  });
}
