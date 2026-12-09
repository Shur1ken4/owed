/**
 * P2P market for claims (Day 7). Escrow model, so a buyer can buy from a Blink while the seller is offline:
 *   LIST   seller signs: claim NFT → Owed escrow (the treasury). Treasury signs nothing.
 *   BUY    buyer + treasury sign ONE tx: buyer's test USDC → seller, claim NFT escrow → buyer.
 *          No reservation needed: once the NFT leaves escrow, every other outstanding buy tx fails atomically.
 *   DELIST treasury sends the NFT back to the seller (seller proved ownership with a wallet signature).
 * The chain decides who owns what; reconcile() brings our records in line with it.
 */
import { fetchAsset, transfer } from "@metaplex-foundation/mpl-core";
import { createIdempotentAssociatedToken, fetchToken, findAssociatedTokenPda, mintTokensTo, transferSol, transferTokens } from "@metaplex-foundation/mpl-toolbox";
import { createNoopSigner, publicKey, signTransaction, sol, type Umi } from "@metaplex-foundation/umi";
import { base58, base64 } from "@metaplex-foundation/umi/serializers";
import type { Claim } from "../claims/store";
import { updateClaim } from "../claims/store";
import { LIMITS, USDC_DECIMALS, ensureDevnetChain, marketFee, requiredPublicKey, treasuryUmi } from "./config";
import { assertDevnet } from "./devnetGuard";
import { SaleError, unexpectedPlugins } from "./atomicSale";
import { verifyBuyMessage } from "./verifySaleTx";

export const LISTING_MS = 120_000; // how long a "listing" (escrow tx built, not yet landed) holds the claim
const toBase = (usd: number) => BigInt(Math.round(usd * 100)) * 10n ** BigInt(USDC_DECIMALS - 2);
export const usdcFromBase = (b: string | bigint) => Number(BigInt(b)) / 10 ** USDC_DECIMALS;

async function checkAsset(umi: Umi, claim: Claim) {
  const collection = requiredPublicKey("OWED_CLAIM_COLLECTION");
  const asset = await fetchAsset(umi, publicKey(claim.asset));
  if (asset.updateAuthority.type !== "Collection" || asset.updateAuthority.address?.toString() !== collection.toString()) {
    throw new SaleError("asset not in Owed Claims collection", "This is not an Owed claim token.");
  }
  const extra = unexpectedPlugins(asset as unknown as Record<string, unknown>);
  if (extra.length) throw new SaleError(`unexpected plugins ${extra.join(",")}`, "This claim token has been modified and can't be traded.");
  if (asset.attributes?.attributeList.find((a) => a.key === "claim_id")?.value !== claim.id) {
    throw new SaleError("claim_id attribute mismatch", "Claim token does not match this claim.");
  }
  return { asset, collection };
}

/** Ask rules: at least 1 test USDC, at most the claim's verified size and the per-claim cap. Cents only. */
export function validateAsk(askUsd: number, claim: Claim): bigint {
  if (!Number.isFinite(askUsd) || askUsd < 1) throw new SaleError("ask too low", "The asking price must be at least 1 test USDC.");
  // Compare in cents with a float tolerance: 619.2 * 100 is 61920.000000000004 in JS.
  if (Math.abs(askUsd * 100 - Math.round(askUsd * 100)) > 1e-6) throw new SaleError("ask precision", "Use at most 2 decimals.");
  if (askUsd > claim.verifiedLossUsd) throw new SaleError("ask above claim", "The asking price can't be more than the verified claim.");
  if (askUsd > LIMITS.maxBidUsdc) throw new SaleError("ask above cap", `The asking price can't be more than ${LIMITS.maxBidUsdc.toLocaleString("en-US")} test USDC.`);
  return toBase(askUsd);
}

/** Unsigned tx for the seller: claim NFT → escrow. Seller pays the fee. The treasury does not sign it. */
export async function buildListTransaction(claim: Claim, seller: string, umi: Umi = treasuryUmi()): Promise<{ transactionBase64: string; lastValidBlockHeight: number }> {
  assertDevnet();
  await ensureDevnetChain(umi);
  const { asset, collection } = await checkAsset(umi, claim);
  if (asset.owner.toString() !== seller) throw new SaleError("seller does not hold NFT", "This wallet doesn't hold the claim token.");
  const s = createNoopSigner(publicKey(seller));
  const builder = transfer(umi, { asset, collection: { publicKey: collection }, authority: s, payer: s, newOwner: umi.identity.publicKey }).setFeePayer(s);
  const { blockhash, lastValidBlockHeight } = await umi.rpc.getLatestBlockhash({ commitment: "confirmed" });
  const tx = builder.setBlockhash(blockhash).build(umi);
  return { transactionBase64: base64.deserialize(umi.transactions.serialize(tx))[0], lastValidBlockHeight };
}

export async function buildBuyTransaction(
  claim: Claim,
  buyer: string,
  umi: Umi = treasuryUmi(),
): Promise<{ transactionBase64: string; askUsdc: number; feeUsdc: number; totalUsdc: number }> {
  assertDevnet();
  await ensureDevnetChain(umi);
  if (claim.status !== "listed" || !claim.listing) throw new SaleError("not listed", "This claim isn't for sale right now.");
  const treasury = umi.identity.publicKey;
  const buyerPk = publicKey(buyer); // throws on bad base58
  if (buyer === claim.owner) throw new SaleError("seller buying own claim", "You listed this claim. Take it off the board instead.");
  if (buyer === treasury.toString()) throw new SaleError("treasury buyer", "Invalid buyer.");
  const ask = BigInt(claim.listing.askUsdcBaseUnits);
  const fee = marketFee(ask); // buyer pays Owed's 2% on top; the seller receives the full ask
  const usdcMint = requiredPublicKey("TEST_USDC_MINT");
  const { asset, collection } = await checkAsset(umi, claim);
  if (asset.owner.toString() !== treasury.toString()) throw new SaleError("NFT not in escrow", "This claim was just sold or taken off the board.");

  const [buyerAta] = findAssociatedTokenPda(umi, { mint: usdcMint, owner: buyerPk });
  const seller = publicKey(claim.owner);
  const [sellerAta] = findAssociatedTokenPda(umi, { mint: usdcMint, owner: seller });
  const [treasuryAta] = findAssociatedTokenPda(umi, { mint: usdcMint, owner: treasury });
  const bal = await fetchToken(umi, buyerAta).then((t) => t.amount).catch(() => 0n);
  if (bal < ask + fee) throw new SaleError("buyer balance low", `You need ${usdcFromBase(ask + fee).toFixed(2)} test USDC (price + 2% fee). Use "Get test USDC" first (free, devnet).`);
  const solBal = await umi.rpc.getBalance(buyerPk);
  if (solBal.basisPoints < sol(0.003).basisPoints) throw new SaleError("buyer SOL low", 'You need a little devnet SOL for the fee. Use "Get test USDC" (it adds devnet SOL too).');

  const b = createNoopSigner(buyerPk);
  const builder = createIdempotentAssociatedToken(umi, { payer: b, owner: seller, mint: usdcMint, ata: sellerAta })
    .add(transferTokens(umi, { source: buyerAta, destination: sellerAta, authority: b, amount: ask }))
    .add(transferTokens(umi, { source: buyerAta, destination: treasuryAta, authority: b, amount: fee }))
    .add(transfer(umi, { asset, collection: { publicKey: collection }, authority: umi.identity, payer: b, newOwner: buyerPk }))
    .setFeePayer(b);
  const { blockhash } = await umi.rpc.getLatestBlockhash({ commitment: "confirmed" });
  const tx = builder.setBlockhash(blockhash).build(umi);

  verifyBuyMessage(tx.message, {
    buyer,
    seller: seller.toString(),
    treasury: treasury.toString(),
    asset: claim.asset,
    collection: collection.toString(),
    usdcMint: usdcMint.toString(),
    buyerUsdcAta: buyerAta.toString(),
    sellerUsdcAta: sellerAta.toString(),
    askBaseUnits: ask,
    treasuryUsdcAta: treasuryAta.toString(),
    feeBaseUnits: fee,
  });
  const sim = await umi.rpc.call<{ value: { err: unknown } }>("simulateTransaction", [
    base64.deserialize(umi.transactions.serialize(tx))[0],
    { encoding: "base64", sigVerify: false, replaceRecentBlockhash: false, commitment: "confirmed" },
  ]);
  if (sim.value.err) throw new SaleError(`buy simulation failed: ${JSON.stringify(sim.value.err)}`, "The purchase would fail on-chain, so we stopped it.");
  const signed = await signTransaction(tx, [umi.identity]); // escrow signs only after every check
  return { transactionBase64: base64.deserialize(umi.transactions.serialize(signed))[0], askUsdc: usdcFromBase(ask), feeUsdc: usdcFromBase(fee), totalUsdc: usdcFromBase(ask + fee) };
}

/** Treasury returns the NFT from escrow to the seller and sends it itself. */
export async function returnFromEscrow(claim: Claim, umi: Umi = treasuryUmi()): Promise<string> {
  assertDevnet();
  await ensureDevnetChain(umi);
  const { asset, collection } = await checkAsset(umi, claim);
  if (asset.owner.toString() !== umi.identity.publicKey.toString()) throw new SaleError("NFT not in escrow", "This claim is no longer in escrow.");
  const res = await transfer(umi, { asset, collection: { publicKey: collection }, newOwner: publicKey(claim.owner) }).sendAndConfirm(umi, { confirm: { commitment: "confirmed" } });
  if (res.result.value.err) throw new Error("delist tx failed");
  return base58.deserialize(res.signature)[0];
}

/**
 * Bring a listing-related record in line with the chain. Safe to call often (one RPC read).
 *  listing + NFT in escrow           → listed
 *  listing + expired + seller holds  → open
 *  listed  + NFT with someone else   → bought (buyer = new owner)
 *  listed  + seller holds again      → open (should only happen via delist)
 */
export async function reconcileListing(claim: Claim, umi: Umi = treasuryUmi(), now = Date.now()): Promise<Claim> {
  if (claim.status !== "listing" && claim.status !== "listed") return claim;
  const owner = (await fetchAsset(umi, publicKey(claim.asset))).owner.toString();
  const treasury = umi.identity.publicKey.toString();
  const r = await updateClaim(claim.id, (c) => {
    if (c.status !== "listing" && c.status !== "listed") return c;
    if (owner === treasury) return c.status === "listing" ? { ...c, status: "listed", pendingUntil: null } : c;
    if (owner === c.owner) {
      if (c.status === "listing" && (c.pendingUntil ?? 0) > now) return c; // seller hasn't sent the escrow tx yet
      return { ...c, status: "open", pendingUntil: null, listing: null };
    }
    if (c.status === "listed") return { ...c, status: "bought", buyer: owner, buySignature: c.buySignature ?? "reconciled-from-chain" };
    return c;
  });
  return typeof r === "string" ? claim : r;
}

/* ---------------- devnet faucet for buyers (worthless test money) ---------------- */
export const FAUCET = { usdc: 1_000, sol: 0.05, solIfBelow: 0.02 } as const;

/** Mints FAUCET.usdc test USDC (treasury is the mint authority) and tops up devnet SOL if low. Server sends. */
export async function dripTestFunds(wallet: string, umi: Umi = treasuryUmi()): Promise<{ signature: string; sol: number }> {
  assertDevnet();
  await ensureDevnetChain(umi);
  const owner = publicKey(wallet);
  const usdcMint = requiredPublicKey("TEST_USDC_MINT");
  const [ata] = findAssociatedTokenPda(umi, { mint: usdcMint, owner });
  let b = createIdempotentAssociatedToken(umi, { owner, mint: usdcMint, ata }).add(
    mintTokensTo(umi, { mint: usdcMint, token: ata, amount: BigInt(FAUCET.usdc) * 10n ** BigInt(USDC_DECIMALS) }),
  );
  const bal = await umi.rpc.getBalance(owner);
  const topUp = bal.basisPoints < sol(FAUCET.solIfBelow).basisPoints;
  if (topUp) b = b.add(transferSol(umi, { destination: owner, amount: sol(FAUCET.sol) }));
  const res = await b.sendAndConfirm(umi, { confirm: { commitment: "confirmed" } });
  if (res.result.value.err) throw new Error("faucet tx failed");
  return { signature: base58.deserialize(res.signature)[0], sol: topUp ? FAUCET.sol : 0 };
}
