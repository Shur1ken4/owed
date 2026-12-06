/**
 * Atomic sale: ONE transaction, two signers.
 *   claimant → treasury : the claim NFT
 *   treasury → claimant : the stored bid in test USDC
 * Either both happen or neither. The server builds + checks + partially signs; the claimant's
 * wallet signs last and sends. Rules: SECURITY.md §2.
 */
import { fetchAsset, transfer } from "@metaplex-foundation/mpl-core";
import {
  createIdempotentAssociatedToken,
  fetchToken,
  findAssociatedTokenPda,
  transferTokens,
} from "@metaplex-foundation/mpl-toolbox";
import { createNoopSigner, publicKey, signTransaction, type Umi } from "@metaplex-foundation/umi";
import { base64 } from "@metaplex-foundation/umi/serializers";
import type { Claim } from "../claims/store";
import { LIMITS, USDC_DECIMALS, ensureDevnetChain, requiredPublicKey, treasuryUmi } from "./config";
import { assertDevnet } from "./devnetGuard";
import { verifySaleMessage, type ExpectedSale } from "./verifySaleTx";

export class SaleError extends Error {
  constructor(
    message: string,
    public publicMessage: string,
  ) {
    super(message);
    this.name = "SaleError";
  }
}

/** Thrown when the chain shows the sale already happened (NFT is with the treasury). */
export class AlreadySettledError extends Error {}

/**
 * The claim NFT may carry only the Attributes plugin Owed put there. Anything else (freeze/burn/
 * transfer delegates the seller added, external adapters…) could let someone interfere with the
 * NFT after Owed pays for it — refuse.
 */
const PLUGIN_KEYS = [
  "royalties", "updateDelegate", "permanentFreezeDelegate", "permanentTransferDelegate", "permanentBurnDelegate",
  "addBlocker", "immutableMetadata", "autograph", "verifiedCreators", "freezeExecute", "permanentFreezeExecute",
  "freezeDelegate", "burnDelegate", "transferDelegate", "edition", "masterEdition", "bubblegumV2", "groups",
] as const;
const ADAPTER_KEYS = ["oracles", "lifecycleHooks", "appDatas", "linkedAppDatas", "dataSections", "linkedLifecycleHooks"] as const;

export function unexpectedPlugins(asset: Record<string, unknown>): string[] {
  const bad: string[] = PLUGIN_KEYS.filter((k) => asset[k] !== undefined);
  for (const k of ADAPTER_KEYS) if (Array.isArray(asset[k]) && (asset[k] as unknown[]).length > 0) bad.push(k);
  return bad;
}

export interface BuiltSale {
  transactionBase64: string; // partially signed by the treasury; claimant must sign
  blockhash: string;
  lastValidBlockHeight: number;
  amountUsdc: string;
}

export async function buildSaleTransaction(claim: Claim, claimantWallet: string, umi: Umi = treasuryUmi()): Promise<BuiltSale> {
  assertDevnet();
  await ensureDevnetChain(umi);
  const treasury = umi.identity.publicKey;
  const claimant = publicKey(claimantWallet); // throws on invalid base58
  const usdcMint = requiredPublicKey("TEST_USDC_MINT");
  const collection = requiredPublicKey("OWED_CLAIM_COLLECTION");
  const amount = BigInt(claim.bidUsdcBaseUnits);

  // ---- business checks (fail closed) ----
  if (claim.owner !== claimant.toString()) throw new SaleError("wallet is not the claimant", "This wallet does not own this claim.");
  if (amount <= 0n) throw new SaleError("non-positive bid", "No offer is available for this claim.");
  if (amount > BigInt(LIMITS.maxBidUsdc) * 10n ** BigInt(USDC_DECIMALS)) throw new SaleError("bid over per-claim cap", "This claim is above our current limit.");

  // ---- on-chain checks: the chain, not our database, decides who owns what ----
  const asset = await fetchAsset(umi, publicKey(claim.asset));
  if (asset.owner.toString() === treasury.toString()) throw new AlreadySettledError("claim NFT already with the treasury");
  if (asset.owner.toString() !== claimant.toString()) throw new SaleError("asset not owned by claimant on-chain", "This wallet no longer holds the claim token.");
  if (asset.updateAuthority.type !== "Collection" || asset.updateAuthority.address?.toString() !== collection.toString()) {
    throw new SaleError("asset not in Owed Claims collection", "This is not an Owed claim token.");
  }
  const extra = unexpectedPlugins(asset as unknown as Record<string, unknown>);
  if (extra.length) throw new SaleError(`asset has unexpected plugins: ${extra.join(",")}`, "This claim token has been modified and can't be sold.");
  const idAttr = asset.attributes?.attributeList.find((a) => a.key === "claim_id")?.value;
  if (idAttr !== claim.id) throw new SaleError("asset claim_id attribute mismatch", "Claim token does not match this claim.");

  const [treasuryAta] = findAssociatedTokenPda(umi, { mint: usdcMint, owner: treasury });
  const [claimantAta] = findAssociatedTokenPda(umi, { mint: usdcMint, owner: claimant });
  const treasuryBalance = (await fetchToken(umi, treasuryAta)).amount;
  if (treasuryBalance < amount) throw new SaleError("treasury balance too low", "Owed's pool can't cover this right now.");

  // ---- build (claimant pays fees + ATA rent) ----
  const claimantSigner = createNoopSigner(claimant);
  const builder = createIdempotentAssociatedToken(umi, { payer: claimantSigner, owner: claimant, mint: usdcMint, ata: claimantAta })
    .add(transfer(umi, { asset, collection: { publicKey: collection }, authority: claimantSigner, payer: claimantSigner, newOwner: treasury }))
    .add(transferTokens(umi, { source: treasuryAta, destination: claimantAta, authority: umi.identity, amount }))
    .setFeePayer(claimantSigner);

  const { blockhash, lastValidBlockHeight } = await umi.rpc.getLatestBlockhash({ commitment: "confirmed" });
  const tx = builder.setBlockhash(blockhash).build(umi); // recent blockhash — never a durable nonce

  const expected: ExpectedSale = {
    claimant: claimant.toString(),
    treasury: treasury.toString(),
    asset: claim.asset,
    collection: collection.toString(),
    usdcMint: usdcMint.toString(),
    treasuryUsdcAta: treasuryAta.toString(),
    claimantUsdcAta: claimantAta.toString(),
    amountBaseUnits: amount,
  };
  verifySaleMessage(tx.message, expected); // throws UnsafeTransactionError

  // ---- simulate (no signatures needed) before we sign anything ----
  const sim = await umi.rpc.call<{ value: { err: unknown; logs: string[] | null } }>("simulateTransaction", [
    base64.deserialize(umi.transactions.serialize(tx))[0],
    { encoding: "base64", sigVerify: false, replaceRecentBlockhash: false, commitment: "confirmed" },
  ]);
  if (sim.value.err) throw new SaleError(`simulation failed: ${JSON.stringify(sim.value.err)}`, "The sale would fail on-chain, so we stopped it.");

  const signed = await signTransaction(tx, [umi.identity]); // treasury signs only after all checks
  return {
    transactionBase64: base64.deserialize(umi.transactions.serialize(signed))[0],
    blockhash,
    lastValidBlockHeight,
    amountUsdc: (Number(amount) / 10 ** USDC_DECIMALS).toFixed(2),
  };
}

/** Sale is final when the chain says the treasury owns the claim NFT. */
export async function isClaimSettled(claim: Claim, umi: Umi = treasuryUmi()): Promise<boolean> {
  const asset = await fetchAsset(umi, publicKey(claim.asset));
  return asset.owner.toString() === umi.identity.publicKey.toString();
}
