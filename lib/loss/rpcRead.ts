/**
 * Minimal READ-ONLY Solana JSON-RPC client (no keys, no writes). Used to read victims' history
 * on mainnet (where the real hacks happened). Writes go through lib/solana/* on devnet only.
 */
const METHODS = new Set(["getSignaturesForAddress", "getTransaction", "getTokenAccountsByOwner", "getGenesisHash", "getBalance"]);

export function mainnetRpcUrl(): string {
  return process.env.SOLANA_MAINNET_RPC_URL || "https://api.mainnet-beta.solana.com";
}

export const isBase58Address = (a: string) => /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(a);

export async function rpc<T>(method: string, params: unknown[], url = mainnetRpcUrl()): Promise<T> {
  if (!METHODS.has(method)) throw new Error(`rpcRead: method ${method} not allowed (read-only client)`);
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
      signal: AbortSignal.timeout(20_000),
    });
    if (res.status === 429 && attempt < 5) {
      await new Promise((r) => setTimeout(r, 500 * 2 ** attempt));
      continue;
    }
    const body = (await res.json()) as { result?: T; error?: { message: string } };
    if (body.error) throw new Error(`RPC ${method}: ${body.error.message}`);
    return body.result as T;
  }
}

export interface SigInfo {
  signature: string;
  blockTime: number | null;
  err: unknown;
}

export interface ParsedTx {
  blockTime: number | null;
  meta: {
    err: unknown;
    fee: number;
    logMessages: string[] | null;
    preBalances: number[];
    postBalances: number[];
    preTokenBalances: TokenBal[];
    postTokenBalances: TokenBal[];
  } | null;
  transaction: { signatures: string[]; message: { accountKeys: { pubkey: string; signer: boolean }[] } };
}
export interface TokenBal {
  accountIndex: number;
  mint: string;
  owner?: string;
  uiTokenAmount: { amount: string; decimals: number };
}

export function getTransaction(sig: string): Promise<ParsedTx | null> {
  return rpc<ParsedTx | null>("getTransaction", [sig, { encoding: "jsonParsed", maxSupportedTransactionVersion: 0, commitment: "finalized" }]);
}

/** All signatures for an address back to `sinceUnix` (paged, capped). */
export async function signaturesSince(address: string, sinceUnix: number, untilUnix?: number, maxPages = 10): Promise<SigInfo[]> {
  const out: SigInfo[] = [];
  let before: string | undefined;
  for (let page = 0; page < maxPages; page++) {
    const batch = await rpc<SigInfo[]>("getSignaturesForAddress", [address, { limit: 1000, before, commitment: "finalized" }]);
    if (batch.length === 0) break;
    for (const s of batch) {
      if (s.blockTime !== null && s.blockTime < sinceUnix) return out;
      if (untilUnix === undefined || s.blockTime === null || s.blockTime <= untilUnix) out.push(s);
    }
    before = batch[batch.length - 1].signature;
  }
  return out;
}
