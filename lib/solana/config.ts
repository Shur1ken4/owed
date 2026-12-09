/**
 * Server-side Solana config + Umi instance with the Owed treasury as identity.
 * NEVER import this from a client component: it reads TREASURY_SECRET_KEY.
 */
import { createUmi } from "@metaplex-foundation/umi-bundle-defaults";
import { mplCore } from "@metaplex-foundation/mpl-core";
import { mplToolbox } from "@metaplex-foundation/mpl-toolbox";
import { keypairIdentity, publicKey, type PublicKey, type Umi } from "@metaplex-foundation/umi";
import { assertDevnet, assertDevnetGenesis } from "./devnetGuard";

if (typeof window !== "undefined") {
  throw new Error("lib/solana/config.ts must never run in the browser (it holds the treasury key).");
}

export const USDC_DECIMALS = 6;

/** Hard caps (fail closed). Overridable by env, but never above these defaults' order of magnitude by accident. */
/** Owed's marketplace fee on peer (board) purchases: paid by the buyer on top of the ask, 0% for sellers. 200 bps = 2%. */
export const MARKET_FEE_BPS = 200n;
/** Fee in USDC base units for an ask (rounded down; an ask is at least 1 USDC so the fee is never zero). */
export const marketFee = (askBaseUnits: bigint) => (askBaseUnits * MARKET_FEE_BPS) / 10_000n;

export const LIMITS = {
  maxBidUsdc: Number(process.env.OWED_MAX_BID_USDC ?? 50_000), // one claim
  pendingSaleMs: 90_000, // how long a built-but-unsent sale tx reserves a claim
};

export function rpcUrl(): string {
  return process.env.SOLANA_RPC_URL || "https://api.devnet.solana.com";
}

export function parseSecretKey(raw: string | undefined, name: string): Uint8Array {
  if (!raw) throw new Error(`${name} is not set. Run: npm run setup:devnet`);
  let arr: unknown;
  try {
    arr = JSON.parse(raw);
  } catch {
    throw new Error(`${name} must be a JSON array of 64 numbers`);
  }
  if (!Array.isArray(arr) || arr.length !== 64 || !arr.every((n) => Number.isInteger(n) && n >= 0 && n <= 255)) {
    throw new Error(`${name} must be a JSON array of 64 numbers`);
  }
  return Uint8Array.from(arr as number[]);
}

export function requiredPublicKey(name: string): PublicKey {
  const v = process.env[name];
  if (!v) throw new Error(`${name} is not set. Run: npm run setup:devnet`);
  return publicKey(v); // throws on invalid base58
}

let cached: Umi | undefined;

/** Umi with the treasury as identity + payer. Refuses to start off devnet. */
export function treasuryUmi(): Umi {
  if (cached) return cached;
  assertDevnet(rpcUrl());
  const umi = createUmi(rpcUrl(), "confirmed").use(mplCore()).use(mplToolbox());
  const kp = umi.eddsa.createKeypairFromSecretKey(parseSecretKey(process.env.TREASURY_SECRET_KEY, "TREASURY_SECRET_KEY"));
  umi.use(keypairIdentity(kp));
  cached = umi;
  return umi;
}

export const explorerTx = (sig: string) => `https://explorer.solana.com/tx/${sig}?cluster=devnet`;
export const explorerAddress = (a: string) => `https://explorer.solana.com/address/${a}?cluster=devnet`;

let genesisChecked: Promise<void> | undefined;
/** Call before any write: confirms (once per process) that the RPC really is devnet. */
export function ensureDevnetChain(umi: Umi = treasuryUmi()): Promise<void> {
  genesisChecked ??= umi.rpc.getGenesisHash().then((g) => assertDevnetGenesis(g, rpcUrl()));
  return genesisChecked.catch((e) => {
    genesisChecked = undefined;
    throw e;
  });
}
