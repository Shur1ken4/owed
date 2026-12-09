/** Owed's marketplace fee, for display (browser-safe). The on-chain amount comes from lib/solana/config.ts marketFee (same 2%). */
export const MARKET_FEE_PCT = 2;
export const buyerFeeUsd = (askUsd: number) => (askUsd * MARKET_FEE_PCT) / 100;
export const buyerTotalUsd = (askUsd: number) => askUsd + buyerFeeUsd(askUsd);
