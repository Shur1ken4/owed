/**
 * Anchors a Claim Passport on Solana devnet: one SPL Memo "owed:passport:v1:<hash>" signed by the Owed treasury.
 * Anyone can look the memo up later and see the passport existed, unchanged, at that time.
 *
 * NOTE: we build the memo instruction by hand. mpl-toolbox's addMemo() borsh-encodes the string, which puts a
 * 4-byte length prefix ("Q\0\0\0") in front of the text on-chain — then the memo is no longer exactly our string.
 */
import { publicKey, transactionBuilder, type Umi } from "@metaplex-foundation/umi";
import { base58 } from "@metaplex-foundation/umi/serializers";
import { anchorMemo } from "../passport/pq";
import { ensureDevnetChain, treasuryUmi } from "./config";

export const MEMO_PROGRAM_ID = "MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr";

export function memoBuilder(umi: Umi, memo: string) {
  return transactionBuilder().add({
    instruction: {
      programId: publicKey(MEMO_PROGRAM_ID),
      keys: [{ pubkey: umi.identity.publicKey, isSigner: true, isWritable: false }],
      data: new TextEncoder().encode(memo), // raw UTF-8, exactly the anchored string
    },
    signers: [umi.identity],
    bytesCreatedOnChain: 0,
  });
}

export async function anchorPassportHash(hash: string): Promise<{ network: "devnet"; memo: string; signature: string }> {
  const umi = treasuryUmi(); // refuses non-devnet RPC URLs
  await ensureDevnetChain(umi); // …and non-devnet genesis hashes
  const memo = anchorMemo(hash);
  const res = await memoBuilder(umi, memo).sendAndConfirm(umi, { confirm: { commitment: "confirmed" } });
  if (res.result.value.err) throw new Error(`memo transaction failed: ${JSON.stringify(res.result.value.err)}`);
  return { network: "devnet", memo, signature: base58.deserialize(res.signature)[0] };
}
