/** The signed part of a Claim Passport (CLAUDE.md §4). Everything here is hashed. */
export interface PassportBody {
  version: "owed.passport.v1";
  hack_id: string;
  claimant_wallet: string;
  method: "protocol_snapshot" | "wallet_drain";
  evidence_tier: "protocol_verified" | "onchain_traced";
  assets: {
    symbol: string;
    mint: string;
    amount: string;
    price_usd_at_hack: string | null;
    price_time: string | null;
    price_source: string;
    value_usd: string | null;
  }[];
  total_usd: string;
  source_txs: { network: string; signature: string }[];
  warnings: string[];
  created_at: string;
}

/** Stored record: body + hash + (Day 6) post-quantum signature and on-chain anchor. */
export interface PassportRecord {
  id: string; // "PP-" + first 16 hex chars of hash
  hash: string; // sha256(canonical(body))
  body: PassportBody;
  pq: { scheme: "falcon-512" | "ml-dsa-44"; signature: string; publicKeyId: string } | null; // Day 6
  anchor: { network: "devnet"; memo: string; signature: string } | null; // Day 6
}
