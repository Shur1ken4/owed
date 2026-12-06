/**
 * Double-sell guard for hacks that already issued a recovery token (e.g. Drift → DFX).
 * A victim who sold or redeemed their DFX no longer holds that exposure, so Owed must not buy it again.
 * Owed pays only for: min(verified loss, recovery tokens STILL held on mainnet × $ per token).
 * Read-only mainnet RPC. (A production version would also escrow the tokens; devnet demo can't move mainnet DFX.)
 */
import type { Hack } from "../hacks/schema";
import { isBase58Address, rpc } from "./rpcRead";

type TokenAccounts = { value: { account: { data: { parsed: { info: { tokenAmount: { amount: string; decimals: number } } } } } }[] };

/** Raw recovery-token balance of `wallet` across all its token accounts for that mint. */
export async function recoveryTokenBalance(hack: Hack, wallet: string): Promise<{ raw: bigint; decimals: number } | null> {
  const rt = hack.recovery_token;
  if (!rt || rt.network !== "solana") return null;
  if (!isBase58Address(wallet)) throw new Error("invalid wallet");
  const r = await rpc<TokenAccounts>("getTokenAccountsByOwner", [wallet, { mint: rt.mint }, { encoding: "jsonParsed", commitment: "finalized" }]);
  let raw = 0n;
  let decimals = 0;
  for (const a of r.value) {
    const t = a.account.data.parsed.info.tokenAmount;
    raw += BigInt(t.amount);
    decimals = t.decimals;
  }
  return { raw, decimals };
}

/** USD of claim Owed may buy: min(verified loss, still-held tokens × claim $/token). Pure. */
export function sellableClaimUsd(verifiedLossUsd: number, held: { raw: bigint; decimals: number } | null, claimUsdPerToken: number): number {
  if (held === null) return verifiedLossUsd; // no recovery token for this hack → nothing to double-sell
  const heldUsd = (Number(held.raw) / 10 ** held.decimals) * claimUsdPerToken;
  return Math.max(0, Math.min(verifiedLossUsd, heldUsd));
}
