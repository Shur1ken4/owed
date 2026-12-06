/**
 * protocol_snapshot mode — the protocol already verified each victim's loss and paid it out as a
 * recovery token (Drift: 1 DFX per 1 USDT of verified loss). We read the victim's own claim
 * transaction(s) from the chain — signed by the victim, executed by the official claim program,
 * log "Created new claim with N claimed" — so the loss is proven, not asserted.
 * CoinGecko converts USDT → USD at the protocol's own oracle time.
 */
import { findAssociatedTokenPda, mplToolbox } from "@metaplex-foundation/mpl-toolbox";
import { publicKey } from "@metaplex-foundation/umi";
import { createUmi } from "@metaplex-foundation/umi-bundle-defaults";
import type { Hack } from "../hacks/schema";
import { add, fromRaw, mul, round, toDecimalString } from "./decimal";
import { getTransaction, isBase58Address, signaturesSince, type ParsedTx } from "./rpcRead";
import { solscanTx, type LossReport } from "./types";
import { historicalPrice } from "../coingecko";

const umi = createUmi("http://127.0.0.1:1").use(mplToolbox()); // PDA math only — never sends

export interface ClaimReceipt {
  signature: string;
  blockTime: number | null;
  claimedRaw: bigint;
}

/** Pure: is this transaction the victim's own claim from the official program? How much? */
export function parseClaimTx(tx: ParsedTx, signature: string, wallet: string, mint: string, claimProgram: string): ClaimReceipt | null {
  if (!tx.meta || tx.meta.err) return null;
  const keys = tx.transaction.message.accountKeys;
  if (!keys.some((k) => k.pubkey === claimProgram)) return null; // official program must be involved
  if (!keys.some((k) => k.pubkey === wallet && k.signer)) return null; // the victim signed it
  if (!(tx.meta.logMessages ?? []).some((l) => /Created new claim with \d+ claimed/.test(l))) return null;
  const pre = new Map(tx.meta.preTokenBalances.filter((b) => b.mint === mint && b.owner === wallet).map((b) => [b.accountIndex, BigInt(b.uiTokenAmount.amount)]));
  let delta = 0n;
  for (const b of tx.meta.postTokenBalances) {
    if (b.mint !== mint || b.owner !== wallet) continue;
    delta += BigInt(b.uiTokenAmount.amount) - (pre.get(b.accountIndex) ?? 0n);
  }
  return delta > 0n ? { signature, blockTime: tx.blockTime, claimedRaw: delta } : null;
}

export async function driftSnapshotLoss(hack: Hack, wallet: string): Promise<LossReport> {
  if (!isBase58Address(wallet)) throw new Error("invalid wallet");
  const rt = hack.recovery_token;
  if (!rt?.claim_program || !hack.snapshot) throw new Error(`${hack.id} has no claim program/snapshot`);
  const warnings: string[] = [];
  const decimals = 6; // DFX: verified on-chain (getAccountInfo, Dec 6 2026)

  const [ata] = findAssociatedTokenPda(umi, { mint: publicKey(rt.mint), owner: publicKey(wallet) });
  const since = Math.floor(Date.parse(rt.claim_program.claims_open_utc) / 1000);
  const scan = await signaturesSince(ata.toString(), since);
  const ok = scan.sigs.filter((s) => !s.err);
  // The claim is the FIRST thing that happens to this token account, so keep the OLDEST transactions.
  const sigs = ok.slice(-200);
  if (!scan.complete || ok.length > 200) warnings.push(`This ${rt.symbol} account has a very long history; only part of it was scanned, so a claim may be missed.`);

  const receipts: ClaimReceipt[] = [];
  for (const s of sigs) {
    const tx = await getTransaction(s.signature);
    const r = tx && parseClaimTx(tx, s.signature, wallet, rt.mint, rt.claim_program.address);
    if (r) receipts.push(r);
  }

  const assets: LossReport["assets"] = [];
  let totalUsd: string | null = null;
  if (receipts.length === 0) {
    warnings.push(`No ${rt.symbol} claim found for this wallet yet. Affected users claim at the official portal first; then the loss can be verified here.`);
  } else {
    const claimed = fromRaw(receipts.reduce((a, r) => a + r.claimedRaw, 0n), decimals);
    const usdtLoss = mul(claimed, toDecimalString(rt.claim_usd_per_token.value)); // 1 DFX = 1 USDT
    const at = new Date(hack.snapshot.oracle_prices_at_utc);
    try {
      const p = await historicalPrice("tether", at);
      const price = toDecimalString(p.data.priceUsd);
      totalUsd = round(mul(usdtLoss, price), 2);
      assets.push({
        symbol: "USDT (verified loss, paid as DFX)",
        mint: `claim:${rt.symbol}`,
        amount: usdtLoss,
        priceUsdAtHack: price,
        priceTime: p.data.pointTime,
        priceSource: `CoinGecko USDT price nearest ${hack.snapshot.oracle_prices_at_utc} (Drift's oracle time) · ${p.endpoint.split("?")[0]}`,
        valueUsd: totalUsd,
      });
    } catch (e) {
      warnings.push(`Could not price USDT at the oracle time (${(e as Error).message}); shown in USDT only.`);
      assets.push({ symbol: "USDT (verified loss, paid as DFX)", mint: `claim:${rt.symbol}`, amount: usdtLoss, priceUsdAtHack: null, priceTime: null, priceSource: "unavailable", valueUsd: null });
    }
  }
  void add;

  return {
    hackId: hack.id,
    wallet,
    method: "protocol_snapshot",
    evidenceTier: "protocol_verified",
    assets,
    totalUsd,
    sourceTxs: receipts.map((r) => ({
      signature: r.signature,
      network: "solana",
      explorer: solscanTx(r.signature),
      note: `Official ${rt.symbol} claim: ${fromRaw(r.claimedRaw, decimals)} ${rt.symbol} = verified loss in USDT`,
    })),
    warnings,
    computedAt: new Date().toISOString(),
  };
}
