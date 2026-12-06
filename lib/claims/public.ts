/** Public, display-only view of a claim (board, claim page, Blink). Server-only. */
import { getHack } from "../hacks";
import { passports } from "../passport/store";
import { usdcFromBase } from "../solana/market";
import type { Claim } from "./store";

export interface PublicClaim {
  id: string;
  hackId: string;
  hackName: string;
  hackDate: string;
  chain: string;
  status: Claim["status"];
  demo: boolean;
  seller: string;
  claimUsd: number;
  askUsd: number | null;
  owedBidUsd: number;
  fairValueUsd: number | null; // Owed's estimate (claim × fair recovery rate at mint time)
  discountPct: number | null; // ask vs Owed's fair-value estimate
  passportId: string | null;
  pqSigned: boolean;
  anchored: boolean;
  buyer: string | null;
  buySignature: string | null;
  escrowSignature: string | null;
  listedAt: string | null;
}

export async function publicClaim(c: Claim): Promise<PublicClaim> {
  const hack = getHack(c.hackId);
  const pp = c.passportId ? await passports.get(c.passportId) : undefined;
  const ask = c.listing ? usdcFromBase(c.listing.askUsdcBaseUnits) : null;
  const fair = c.bid ? Math.round(c.verifiedLossUsd * c.bid.fairRate * 100) / 100 : null;
  return {
    id: c.id,
    hackId: c.hackId,
    hackName: hack?.name ?? c.hackId,
    hackDate: hack?.date_utc.value ?? c.createdAt,
    chain: hack?.chain ?? "solana",
    status: c.status,
    demo: c.demo,
    seller: c.owner,
    claimUsd: c.verifiedLossUsd,
    askUsd: ask,
    owedBidUsd: usdcFromBase(c.bidUsdcBaseUnits),
    fairValueUsd: fair,
    discountPct: ask !== null && fair ? Math.round((1 - ask / fair) * 1000) / 10 : null,
    passportId: c.passportId,
    pqSigned: Boolean(pp?.pq),
    anchored: Boolean(pp?.anchor),
    buyer: c.buyer,
    buySignature: c.buySignature,
    escrowSignature: c.listing?.escrowSignature ?? null,
    listedAt: c.listing?.listedAt ?? null,
  };
}
