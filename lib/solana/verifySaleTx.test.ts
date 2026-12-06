import { describe, expect, it } from "vitest";
import { createUmi } from "@metaplex-foundation/umi-bundle-defaults";
import { mplCore, transfer } from "@metaplex-foundation/mpl-core";
import {
  addMemo,
  createIdempotentAssociatedToken,
  findAssociatedTokenPda,
  mplToolbox,
  setComputeUnitLimit,
  transferSol,
  transferTokens,
} from "@metaplex-foundation/mpl-toolbox";
import { createNoopSigner, generateSigner, sol, type PublicKey, type TransactionBuilder } from "@metaplex-foundation/umi";
import { UnsafeTransactionError, verifySaleMessage, type ExpectedSale } from "./verifySaleTx";

// Offline: no RPC calls are made (we set a fake blockhash and only build).
const umi = createUmi("http://127.0.0.1:8899").use(mplCore()).use(mplToolbox());
const treasury = generateSigner(umi);
const claimantKey = generateSigner(umi).publicKey;
const attackerKey = generateSigner(umi).publicKey;
const claimant = createNoopSigner(claimantKey);
const treasurySigner = createNoopSigner(treasury.publicKey);
const usdc = generateSigner(umi).publicKey;
const collection = generateSigner(umi).publicKey;
const assetKey = generateSigner(umi).publicKey;
const [treasuryAta] = findAssociatedTokenPda(umi, { mint: usdc, owner: treasury.publicKey });
const [claimantAta] = findAssociatedTokenPda(umi, { mint: usdc, owner: claimantKey });
const [attackerAta] = findAssociatedTokenPda(umi, { mint: usdc, owner: attackerKey });
const BID = 250_000_000n; // 250 test USDC
const BLOCKHASH = "11111111111111111111111111111111";

const expected: ExpectedSale = {
  claimant: claimantKey.toString(),
  treasury: treasury.publicKey.toString(),
  asset: assetKey.toString(),
  collection: collection.toString(),
  usdcMint: usdc.toString(),
  treasuryUsdcAta: treasuryAta.toString(),
  claimantUsdcAta: claimantAta.toString(),
  amountBaseUnits: BID,
};

const asset = (key: PublicKey, owner: PublicKey) => ({ publicKey: key, owner, oracles: [], lifecycleHooks: [] }) as never;

function ata() {
  return createIdempotentAssociatedToken(umi, { payer: claimant, owner: claimantKey, mint: usdc, ata: claimantAta });
}
function claimTransfer(o: { asset?: PublicKey; newOwner?: PublicKey; authority?: typeof claimant } = {}) {
  return transfer(umi, {
    asset: asset(o.asset ?? assetKey, claimantKey),
    collection: { publicKey: collection, oracles: [], lifecycleHooks: [] } as never,
    authority: o.authority ?? claimant,
    payer: claimant,
    newOwner: o.newOwner ?? treasury.publicKey,
  });
}
function usdcTransfer(o: { amount?: bigint; dest?: PublicKey; source?: PublicKey } = {}) {
  return transferTokens(umi, { source: o.source ?? treasuryAta, destination: o.dest ?? claimantAta, authority: treasurySigner, amount: o.amount ?? BID });
}
const msg = (b: TransactionBuilder, payer = claimant) => b.setFeePayer(payer).setBlockhash(BLOCKHASH).build(umi).message;

describe("sale transaction allow-list", () => {
  it("accepts the one legitimate sale (with and without compute budget / ATA)", () => {
    expect(() => verifySaleMessage(msg(ata().add(claimTransfer()).add(usdcTransfer())), expected)).not.toThrow();
    expect(() => verifySaleMessage(msg(setComputeUnitLimit(umi, { units: 200_000 }).add(claimTransfer()).add(usdcTransfer())), expected)).not.toThrow();
  });

  const attacks: [string, () => TransactionBuilder, (typeof claimant)?][] = [
    ["inflated USDC amount", () => ata().add(claimTransfer()).add(usdcTransfer({ amount: BID * 10n }))],
    ["USDC sent to attacker", () => ata().add(claimTransfer()).add(usdcTransfer({ dest: attackerAta }))],
    ["USDC from another account", () => ata().add(claimTransfer()).add(usdcTransfer({ source: attackerAta }))],
    ["claim NFT sent to attacker", () => ata().add(claimTransfer({ newOwner: attackerKey })).add(usdcTransfer())],
    ["different (fake) asset", () => ata().add(claimTransfer({ asset: attackerKey })).add(usdcTransfer())],
    ["treasury moves a claim it holds (authority = treasury)", () => ata().add(claimTransfer({ authority: treasurySigner, newOwner: claimantKey })).add(usdcTransfer())],
    ["USDC without giving the claim", () => ata().add(usdcTransfer())],
    ["two USDC transfers", () => ata().add(claimTransfer()).add(usdcTransfer()).add(usdcTransfer())],
    ["extra SOL drain from treasury", () => ata().add(claimTransfer()).add(usdcTransfer()).add(transferSol(umi, { source: treasurySigner, destination: attackerKey, amount: sol(1) }))],
    ["extra memo (unknown program)", () => ata().add(claimTransfer()).add(usdcTransfer()).add(addMemo(umi, { memo: "hi" }))],
    ["treasury pays the fees", () => ata().add(claimTransfer()).add(usdcTransfer()), treasurySigner],
  ];

  for (const [name, build, payer] of attacks) {
    it(`refuses: ${name}`, () => {
      expect(() => verifySaleMessage(msg(build(), payer), expected)).toThrow(UnsafeTransactionError);
    });
  }
});
