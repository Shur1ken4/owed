/**
 * Allow-list check run on every sale transaction RIGHT BEFORE the treasury signs it.
 * (SECURITY.md §2.) Pure function — no network — so it is exhaustively unit-tested.
 *
 * The only transaction the treasury will ever co-sign:
 *   [compute budget]*  (optional, paid by the claimant)
 *   create-ATA-idempotent  payer=claimant, ata=claimant USDC ATA, owner=claimant, mint=test USDC   (optional)
 *   Core TransferV1        asset=claim NFT, collection=Owed Claims, authority=claimant, newOwner=treasury
 *   SPL Token Transfer     source=treasury USDC ATA, dest=claimant USDC ATA, authority=treasury, amount=stored bid
 * Fee payer = claimant. Exactly 2 signers: claimant + treasury. No lookup tables.
 */
import type { TransactionMessage } from "@metaplex-foundation/umi";

export const PROGRAMS = {
  core: "CoREENxT6tW1HoK8ypY1SxRMZTcVPm7R94rH4PZNhX7d",
  token: "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA",
  ata: "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL",
  computeBudget: "ComputeBudget111111111111111111111111111111",
  system: "11111111111111111111111111111111",
} as const;

const DISC = { coreTransferV1: 14, tokenTransfer: 3, ataCreateIdempotent: 1 } as const;

export interface ExpectedSale {
  claimant: string;
  treasury: string;
  asset: string;
  collection: string;
  usdcMint: string;
  treasuryUsdcAta: string;
  claimantUsdcAta: string;
  amountBaseUnits: bigint;
}

export class UnsafeTransactionError extends Error {
  constructor(reason: string) {
    super(`Refusing to sign: ${reason}`);
    this.name = "UnsafeTransactionError";
  }
}

function u64le(data: Uint8Array, offset: number): bigint {
  if (data.length < offset + 8) throw new UnsafeTransactionError("token transfer data too short");
  let v = 0n;
  for (let i = 7; i >= 0; i--) v = (v << 8n) | BigInt(data[offset + i]);
  return v;
}

export function verifySaleMessage(msg: TransactionMessage, x: ExpectedSale): void {
  const fail = (r: string): never => {
    throw new UnsafeTransactionError(r);
  };
  const keys = msg.accounts.map(String);
  const at = (i: number) => keys[i] ?? fail(`account index ${i} out of range`);

  if (msg.addressLookupTables.length > 0) fail("address lookup tables are not allowed");
  if (at(0) !== x.claimant) fail("fee payer must be the claimant");
  const nSigners = msg.header.numRequiredSignatures;
  const signers = keys.slice(0, nSigners);
  if (nSigners !== 2 || !signers.includes(x.claimant) || !signers.includes(x.treasury)) {
    fail(`signers must be exactly claimant + treasury (got ${signers.join(",")})`);
  }

  let coreTransfers = 0;
  let tokenTransfers = 0;
  let ataCreates = 0;

  for (const ix of msg.instructions) {
    const program = at(ix.programIndex);
    const acc = (i: number) => at(ix.accountIndexes[i] ?? fail(`missing account #${i} for ${program}`));
    const d = ix.data;

    if (program === PROGRAMS.computeBudget) continue; // limits/priority fee, paid by claimant

    if (program === PROGRAMS.ata) {
      if (d.length !== 1 || d[0] !== DISC.ataCreateIdempotent) fail("only create-ATA-idempotent is allowed");
      if (acc(0) !== x.claimant) fail("ATA rent payer must be the claimant");
      if (acc(1) !== x.claimantUsdcAta) fail("ATA address must be the claimant's test-USDC ATA");
      if (acc(2) !== x.claimant) fail("ATA owner must be the claimant");
      if (acc(3) !== x.usdcMint) fail("ATA mint must be test USDC");
      ataCreates++;
      continue;
    }

    if (program === PROGRAMS.core) {
      if (d[0] !== DISC.coreTransferV1) fail("only Core TransferV1 is allowed");
      // TransferV1 accounts: asset, collection, payer, authority, newOwner, systemProgram, logWrapper
      if (acc(0) !== x.asset) fail("wrong claim asset");
      if (acc(1) !== x.collection) fail("asset must be in the Owed Claims collection");
      if (acc(2) !== x.claimant) fail("transfer payer must be the claimant");
      if (acc(3) !== x.claimant) fail("transfer authority must be the claimant");
      if (acc(4) !== x.treasury) fail("claim must go to the treasury");
      coreTransfers++;
      continue;
    }

    if (program === PROGRAMS.token) {
      if (d[0] !== DISC.tokenTransfer || d.length !== 9) fail("only SPL Token Transfer is allowed");
      if (acc(0) !== x.treasuryUsdcAta) fail("USDC must come from the treasury's test-USDC account");
      if (acc(1) !== x.claimantUsdcAta) fail("USDC must go to the claimant's test-USDC account");
      if (acc(2) !== x.treasury) fail("transfer authority must be the treasury");
      if (ix.accountIndexes.length !== 3) fail("unexpected extra accounts on token transfer");
      if (u64le(d, 1) !== x.amountBaseUnits) fail(`amount ${u64le(d, 1)} != stored bid ${x.amountBaseUnits}`);
      tokenTransfers++;
      continue;
    }

    fail(`program ${program} is not allowed`);
  }

  if (coreTransfers !== 1) fail(`expected exactly 1 claim transfer, got ${coreTransfers}`);
  if (tokenTransfers !== 1) fail(`expected exactly 1 USDC transfer, got ${tokenTransfers}`);
  if (ataCreates > 1) fail("at most one ATA creation");
}

/**
 * P2P purchase of a LISTED claim (Blink / board). The claim NFT sits in Owed's escrow (the treasury).
 * The only purchase transaction the treasury will co-sign:
 *   [compute budget]*        (optional, paid by the buyer)
 *   create-ATA-idempotent    payer=buyer, ata=seller's test-USDC ATA, owner=seller, mint=test USDC   (optional)
 *   SPL Token Transfer       source=buyer USDC ATA, dest=seller USDC ATA, authority=buyer, amount=stored ask
 *   Core TransferV1          asset=claim NFT, collection=Owed Claims, payer=buyer, authority=treasury, newOwner=buyer
 * Fee payer = buyer. Exactly 2 signers: buyer + treasury. The treasury moves NOTHING but this one NFT.
 */
export interface ExpectedBuy {
  buyer: string;
  seller: string;
  treasury: string;
  asset: string;
  collection: string;
  usdcMint: string;
  buyerUsdcAta: string;
  sellerUsdcAta: string;
  askBaseUnits: bigint;
  treasuryUsdcAta: string; // Owed's fee goes here
  feeBaseUnits: bigint; // buyer-paid marketplace fee (2%)
}

export function verifyBuyMessage(msg: TransactionMessage, x: ExpectedBuy): void {
  const fail = (r: string): never => {
    throw new UnsafeTransactionError(r);
  };
  if (x.buyer === x.treasury || x.buyer === x.seller) fail("buyer must not be the treasury or the seller");
  const keys = msg.accounts.map(String);
  const at = (i: number) => keys[i] ?? fail(`account index ${i} out of range`);

  if (msg.addressLookupTables.length > 0) fail("address lookup tables are not allowed");
  if (at(0) !== x.buyer) fail("fee payer must be the buyer");
  const nSigners = msg.header.numRequiredSignatures;
  const signers = keys.slice(0, nSigners);
  if (nSigners !== 2 || !signers.includes(x.buyer) || !signers.includes(x.treasury)) {
    fail(`signers must be exactly buyer + treasury (got ${signers.join(",")})`);
  }

  if (x.feeBaseUnits <= 0n) fail("marketplace fee must be positive");
  let coreTransfers = 0;
  let sellerPayments = 0;
  let feePayments = 0;
  let ataCreates = 0;
  for (const ix of msg.instructions) {
    const program = at(ix.programIndex);
    const acc = (i: number) => at(ix.accountIndexes[i] ?? fail(`missing account #${i} for ${program}`));
    const d = ix.data;
    if (program === PROGRAMS.computeBudget) continue;
    if (program === PROGRAMS.ata) {
      if (d.length !== 1 || d[0] !== DISC.ataCreateIdempotent) fail("only create-ATA-idempotent is allowed");
      if (acc(0) !== x.buyer) fail("ATA rent payer must be the buyer");
      if (acc(1) !== x.sellerUsdcAta) fail("ATA address must be the seller's test-USDC ATA");
      if (acc(2) !== x.seller) fail("ATA owner must be the seller");
      if (acc(3) !== x.usdcMint) fail("ATA mint must be test USDC");
      ataCreates++;
      continue;
    }
    if (program === PROGRAMS.core) {
      if (d[0] !== DISC.coreTransferV1) fail("only Core TransferV1 is allowed");
      if (acc(0) !== x.asset) fail("wrong claim asset");
      if (acc(1) !== x.collection) fail("asset must be in the Owed Claims collection");
      if (acc(2) !== x.buyer) fail("transfer payer must be the buyer");
      if (acc(3) !== x.treasury) fail("escrow (treasury) must be the transfer authority");
      if (acc(4) !== x.buyer) fail("claim must go to the buyer");
      coreTransfers++;
      continue;
    }
    if (program === PROGRAMS.token) {
      if (d[0] !== DISC.tokenTransfer || d.length !== 9) fail("only SPL Token Transfer is allowed");
      if (acc(0) !== x.buyerUsdcAta) fail("USDC must come from the buyer's test-USDC account");
      if (acc(2) !== x.buyer) fail("transfer authority must be the buyer");
      if (ix.accountIndexes.length !== 3) fail("unexpected extra accounts on token transfer");
      const amount = u64le(d, 1);
      if (acc(1) === x.sellerUsdcAta) {
        if (amount !== x.askBaseUnits) fail(`amount ${amount} != stored ask ${x.askBaseUnits}`);
        sellerPayments++;
      } else if (acc(1) === x.treasuryUsdcAta) {
        if (amount !== x.feeBaseUnits) fail(`fee amount ${amount} != ${x.feeBaseUnits}`);
        feePayments++;
      } else fail("USDC must go to the seller's test-USDC account (or the fee to Owed's)");
      continue;
    }
    fail(`program ${program} is not allowed`);
  }
  if (coreTransfers !== 1) fail(`expected exactly 1 claim transfer, got ${coreTransfers}`);
  if (sellerPayments !== 1) fail(`expected exactly 1 USDC transfer to the seller, got ${sellerPayments}`);
  if (feePayments !== 1) fail(`expected exactly 1 fee transfer to Owed, got ${feePayments}`);
  if (ataCreates > 1) fail("at most one ATA creation");
}
