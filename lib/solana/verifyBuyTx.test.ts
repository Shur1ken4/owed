import { describe, expect, it } from "vitest";
import { createUmi } from "@metaplex-foundation/umi-bundle-defaults";
import { mplCore, transfer } from "@metaplex-foundation/mpl-core";
import { createIdempotentAssociatedToken, findAssociatedTokenPda, mplToolbox, setComputeUnitLimit, transferSol, transferTokens } from "@metaplex-foundation/mpl-toolbox";
import { createNoopSigner, generateSigner, sol, type PublicKey, type Signer, type TransactionBuilder } from "@metaplex-foundation/umi";
import { UnsafeTransactionError, verifyBuyMessage, type ExpectedBuy } from "./verifySaleTx";

const umi = createUmi("http://127.0.0.1:8899").use(mplCore()).use(mplToolbox());
const key = () => generateSigner(umi).publicKey;
const treasuryKey = key(), buyerKey = key(), sellerKey = key(), attackerKey = key();
const usdc = key(), collection = key(), assetKey = key();
const treasury = createNoopSigner(treasuryKey), buyer = createNoopSigner(buyerKey);
const ataOf = (owner: PublicKey) => findAssociatedTokenPda(umi, { mint: usdc, owner })[0];
const ASK = 300_000_000n;
const FEE = 6_000_000n; // 2%

const x: ExpectedBuy = {
  buyer: buyerKey.toString(),
  seller: sellerKey.toString(),
  treasury: treasuryKey.toString(),
  asset: assetKey.toString(),
  collection: collection.toString(),
  usdcMint: usdc.toString(),
  buyerUsdcAta: ataOf(buyerKey).toString(),
  sellerUsdcAta: ataOf(sellerKey).toString(),
  askBaseUnits: ASK,
  treasuryUsdcAta: ataOf(treasuryKey).toString(),
  feeBaseUnits: FEE,
};

const sellerAta = (payer: Signer = buyer, owner = sellerKey) => createIdempotentAssociatedToken(umi, { payer, owner, mint: usdc, ata: ataOf(owner) });
const pay = (o: { amount?: bigint; to?: PublicKey; from?: PublicKey; authority?: Signer } = {}) =>
  transferTokens(umi, { source: o.from ?? ataOf(buyerKey), destination: o.to ?? ataOf(sellerKey), authority: o.authority ?? buyer, amount: o.amount ?? ASK });
const nft = (o: { newOwner?: PublicKey; authority?: Signer; payer?: Signer; asset?: PublicKey } = {}) =>
  transfer(umi, {
    asset: { publicKey: o.asset ?? assetKey, owner: treasuryKey, oracles: [], lifecycleHooks: [] } as never,
    collection: { publicKey: collection, oracles: [], lifecycleHooks: [] } as never,
    authority: o.authority ?? treasury,
    payer: o.payer ?? buyer,
    newOwner: o.newOwner ?? buyerKey,
  });
const msg = (b: TransactionBuilder, payer: Signer = buyer) => b.setFeePayer(payer).setBlockhash("11111111111111111111111111111111").build(umi).message;
const fee = (o: { amount?: bigint; to?: PublicKey } = {}) => pay({ amount: o.amount ?? FEE, to: o.to ?? ataOf(treasuryKey) });
const good = () => sellerAta().add(pay()).add(fee()).add(nft());
const bad = (b: TransactionBuilder, re: RegExp, payer?: Signer) => expect(() => verifyBuyMessage(msg(b, payer), x)).toThrow(re);

describe("verifyBuyMessage (treasury co-signs a P2P purchase only if it is exactly this)", () => {
  it("accepts the honest purchase (with and without ATA creation / compute budget)", () => {
    expect(() => verifyBuyMessage(msg(good()), x)).not.toThrow();
    expect(() => verifyBuyMessage(msg(pay().add(fee()).add(nft())), x)).not.toThrow();
    expect(() => verifyBuyMessage(msg(setComputeUnitLimit(umi, { units: 200_000 }).add(good())), x)).not.toThrow();
  });
  it("refuses paying less than the ask, or paying someone else", () => {
    bad(sellerAta().add(pay({ amount: ASK - 1n })).add(fee()).add(nft()), /amount/);
    bad(sellerAta(buyer, attackerKey).add(pay({ to: ataOf(attackerKey) })).add(fee()).add(nft()), /seller/);
  });
  it("refuses making the treasury pay (USDC or SOL)", () => {
    bad(sellerAta().add(pay({ from: ataOf(treasuryKey), authority: treasury })).add(fee()).add(nft()), /buyer/);
    bad(good().add(transferSol(umi, { source: treasury, destination: attackerKey, amount: sol(1) })), /not allowed/);
  });
  it("refuses sending the claim elsewhere, a different claim, or making the treasury pay rent/fees", () => {
    bad(sellerAta().add(pay()).add(fee()).add(nft({ newOwner: attackerKey })), /buyer/);
    bad(sellerAta().add(pay()).add(fee()).add(nft({ asset: key() })), /wrong claim/);
    bad(sellerAta().add(pay()).add(fee()).add(nft({ payer: treasury })), /payer/);
    bad(sellerAta(treasury).add(pay()).add(fee()).add(nft()), /payer/);
    bad(good(), /fee payer/, treasury);
  });
  it("refuses a missing NFT leg, a missing payment, or two NFT transfers", () => {
    bad(sellerAta().add(pay()).add(fee()), /signers|1 claim transfer/);
    bad(sellerAta().add(fee()).add(nft()), /1 USDC transfer to the seller/);
    bad(good().add(nft()), /1 claim transfer/);
  });
  it("requires exactly the 2% fee, paid once, to Owed's account", () => {
    bad(sellerAta().add(pay()).add(nft()), /1 fee transfer/);
    bad(sellerAta().add(pay()).add(fee({ amount: FEE - 1n })).add(nft()), /fee amount/);
    bad(sellerAta().add(pay()).add(fee()).add(fee()).add(nft()), /1 fee transfer/);
    bad(sellerAta().add(pay()).add(fee({ to: ataOf(attackerKey) })).add(nft()), /seller's test-USDC account \(or the fee/);
    expect(() => verifyBuyMessage(msg(good()), { ...x, feeBaseUnits: 0n })).toThrow(/fee must be positive/);
  });
  it("refuses the seller (or the treasury) as buyer", () => {
    expect(() => verifyBuyMessage(msg(good()), { ...x, buyer: x.seller })).toThrow(UnsafeTransactionError);
    expect(() => verifyBuyMessage(msg(good()), { ...x, buyer: x.treasury })).toThrow(UnsafeTransactionError);
  });
});
