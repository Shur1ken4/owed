/** Output of loss reconstruction. Every number carries where it came from. */
export interface LossAsset {
  symbol: string;
  mint: string; // token mint / "native:SOL" / "claim:DFX"
  amount: string; // decimal string, exact
  priceUsdAtHack: string | null; // null = could not price (then listed in warnings, never guessed)
  priceTime: string | null; // ISO time of the price point used
  priceSource: string; // e.g. "CoinGecko /coins/tether/market_chart/range"
  valueUsd: string | null;
}

export type EvidenceTier = "protocol_verified" | "onchain_traced";

export interface LossReport {
  hackId: string;
  wallet: string;
  method: "protocol_snapshot" | "wallet_drain";
  evidenceTier: EvidenceTier;
  assets: LossAsset[];
  totalUsd: string | null;
  sourceTxs: { signature: string; network: string; explorer: string; note: string }[];
  warnings: string[];
  computedAt: string;
}

export const solscanTx = (sig: string) => `https://solscan.io/tx/${sig}`;
