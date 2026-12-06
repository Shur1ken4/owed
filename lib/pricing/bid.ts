/**
 * Owed's instant bid — CLAUDE.md §4, kept simple, transparent and conservative.
 *
 *   expected_recovery_rate = (recovered + p_pledges·pledged + p_frozen·frozen + p_funds·stolen_now) / total_loss
 *   market_implied_rate    = recovery-token price per $1 of claim (e.g. DFX price), if a market exists
 *   fair_rate              = w·market + (1−w)·expected        (only expected if there is no market)
 *   bid_rate               = fair_rate · (1 − risk_discount)
 *                            and never above market_rate · (1 − market_spread)   ← arbitrage guard
 *   instant_bid_usd        = min(verified_loss · bid_rate, cap)    rounded DOWN to the cent
 *
 * Why the arbitrage guard: if Owed paid more per $1 of claim than the recovery token trades for,
 * anyone could buy the token cheap and sell the same exposure to Owed. Owed's edge is SIZE
 * (no slippage on a large claim), not paying above market.
 *
 * Every probability is an assumption shown to the user — never presented as fact.
 */

export interface BidAssumptions {
  pPledges: number; // chance pledged-but-unpaid money is actually paid
  pFrozen: number; // chance frozen funds are returned
  pFunds: number; // chance funds still held by the attacker are recovered
  marketWeight: number; // weight of the market price in the fair value (0..1)
  riskDiscount: number; // Owed's discount for time + risk
  marketSpread: number; // Owed bids at least this much below the market price
}

export const DEFAULT_ASSUMPTIONS: BidAssumptions = {
  pPledges: 0.5,
  pFrozen: 0.5,
  pFunds: 0.05,
  marketWeight: 0.5,
  riskDiscount: 0.4,
  marketSpread: 0.1,
};

export interface BidInputs {
  verifiedLossUsd: number;
  totalHackLossUsd: number;
  recoveredUsd: number;
  pledgedUsd: number;
  frozenUsd: number;
  stolenFundsNowUsd: number | null; // null = unavailable (treated as 0, warned)
  marketRate: number | null; // price per $1 of claim, null = no market
  capUsd: number; // min(per-claim cap, treasury balance)
}

export interface Bid {
  expectedRate: number;
  marketRate: number | null;
  fairRate: number;
  fairValueUsd: number;
  bidRate: number;
  bidUsd: number;
  limitedBy: "model" | "market" | "cap";
  holdRange: { lowRate: number; highRate: number }; // nothing more recovered … everything recovered
  assumptions: BidAssumptions;
  warnings: string[];
}

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const floorCents = (x: number) => Math.floor(x * 100 + 1e-9) / 100;

export function validateAssumptions(a: BidAssumptions): BidAssumptions {
  for (const [k, v] of Object.entries(a)) if (!(typeof v === "number" && v >= 0 && v <= 1)) throw new RangeError(`assumption ${k} must be between 0 and 1`);
  if (a.riskDiscount < 0.1) throw new RangeError("riskDiscount must be at least 0.1"); // Owed never bids at fair value
  return a;
}

export function computeBid(i: BidInputs, a: BidAssumptions = DEFAULT_ASSUMPTIONS): Bid {
  validateAssumptions(a);
  const nonNeg = (k: string, v: number) => {
    if (!(Number.isFinite(v) && v >= 0)) throw new RangeError(`${k} must be a non-negative number`);
  };
  nonNeg("verifiedLossUsd", i.verifiedLossUsd);
  nonNeg("recoveredUsd", i.recoveredUsd);
  nonNeg("pledgedUsd", i.pledgedUsd);
  nonNeg("frozenUsd", i.frozenUsd);
  nonNeg("capUsd", i.capUsd);
  if (!(i.totalHackLossUsd > 0)) throw new RangeError("totalHackLossUsd must be > 0");
  if (i.stolenFundsNowUsd !== null) nonNeg("stolenFundsNowUsd", i.stolenFundsNowUsd);
  if (i.marketRate !== null) nonNeg("marketRate", i.marketRate);

  const warnings: string[] = [];
  const stolen = i.stolenFundsNowUsd ?? 0;
  if (i.stolenFundsNowUsd === null) warnings.push("Stolen-funds value unavailable — counted as $0 (conservative).");

  const expectedRate = clamp01((i.recoveredUsd + a.pPledges * i.pledgedUsd + a.pFrozen * i.frozenUsd + a.pFunds * stolen) / i.totalHackLossUsd);
  const marketRate = i.marketRate === null ? null : clamp01(i.marketRate);
  if (marketRate === null) warnings.push("No market for this claim — fair value uses the recovery model only.");
  const fairRate = marketRate === null ? expectedRate : a.marketWeight * marketRate + (1 - a.marketWeight) * expectedRate;

  let bidRate = fairRate * (1 - a.riskDiscount);
  let limitedBy: Bid["limitedBy"] = "model";
  if (marketRate !== null && bidRate > marketRate * (1 - a.marketSpread)) {
    bidRate = marketRate * (1 - a.marketSpread);
    limitedBy = "market";
  }
  let bidUsd = floorCents(i.verifiedLossUsd * bidRate);
  if (bidUsd > i.capUsd) {
    bidUsd = floorCents(i.capUsd);
    limitedBy = "cap";
    warnings.push(`Bid capped at $${bidUsd.toFixed(2)} (per-claim limit / treasury balance).`);
  }

  return {
    expectedRate,
    marketRate,
    fairRate,
    fairValueUsd: i.verifiedLossUsd * fairRate,
    bidRate,
    bidUsd,
    limitedBy,
    holdRange: {
      lowRate: clamp01(i.recoveredUsd / i.totalHackLossUsd),
      highRate: clamp01((i.recoveredUsd + i.pledgedUsd + i.frozenUsd + stolen) / i.totalHackLossUsd),
    },
    assumptions: a,
    warnings,
  };
}
