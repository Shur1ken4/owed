/**
 * One-time devnet setup (safe to run again — it skips what already exists):
 *  1. Treasury keypair  → TREASURY_SECRET_KEY in .env.local (never printed)
 *  2. Devnet SOL for fees (airdrop; falls back to telling you to use faucet.solana.com)
 *  3. "Test USDC" mint (6 decimals, treasury is mint authority) → TEST_USDC_MINT
 *  4. 100,000 test USDC into the treasury
 *  5. "Owed Claims" Metaplex Core collection (treasury = update authority) → OWED_CLAIM_COLLECTION
 *  6. A demo claimant keypair in .keys/ (git-ignored) for the scripted end-to-end sale
 * Run: npm run setup:devnet
 */
import { mkdirSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { loadEnv, setEnv } from "./env-file";
loadEnv();

import { createCollection } from "@metaplex-foundation/mpl-core";
import { createIdempotentAssociatedToken, createMint, fetchToken, findAssociatedTokenPda, mintTokensTo } from "@metaplex-foundation/mpl-toolbox";
import { generateSigner, publicKey, sol, some, none } from "@metaplex-foundation/umi";
import { createUmi } from "@metaplex-foundation/umi-bundle-defaults";
import { explorerAddress, rpcUrl, treasuryUmi } from "../lib/solana/config";
import { assertDevnet } from "../lib/solana/devnetGuard";

const USDC_TO_MINT = 100_000n * 1_000_000n;

async function main() {
  assertDevnet(rpcUrl(), process.env.NEXT_PUBLIC_SOLANA_CLUSTER ?? "devnet");

  // 1. treasury
  if (!process.env.TREASURY_SECRET_KEY) {
    const kp = createUmi(rpcUrl()).eddsa.generateKeypair();
    setEnv("TREASURY_SECRET_KEY", JSON.stringify(Array.from(kp.secretKey)));
    console.log("1. Created a new treasury keypair (saved to .env.local, not printed).");
  } else console.log("1. Treasury keypair already set.");
  const umi = treasuryUmi();
  const treasury = umi.identity.publicKey;
  console.log(`   Treasury: ${treasury}  ${explorerAddress(treasury.toString())}`);

  // 2. SOL
  let bal = await umi.rpc.getBalance(treasury);
  if (bal.basisPoints < sol(1).basisPoints) {
    try {
      await umi.rpc.airdrop(treasury, sol(2));
      bal = await umi.rpc.getBalance(treasury);
      console.log("2. Airdropped 2 devnet SOL.");
    } catch {
      console.log(`2. Airdrop refused (devnet faucet is rate-limited).\n   → Open https://faucet.solana.com , paste ${treasury}, request 2 SOL, then run this again.`);
      process.exit(1);
    }
  } else console.log("2. Treasury has enough SOL.");
  console.log(`   Balance: ${Number(bal.basisPoints) / 1e9} SOL`);

  // 3. test USDC mint
  if (!process.env.TEST_USDC_MINT) {
    const mint = generateSigner(umi);
    await createMint(umi, { mint, decimals: 6, mintAuthority: treasury, freezeAuthority: none() }).sendAndConfirm(umi);
    setEnv("TEST_USDC_MINT", mint.publicKey.toString());
    console.log(`3. Created Test USDC mint ${mint.publicKey}`);
  } else console.log(`3. Test USDC mint exists: ${process.env.TEST_USDC_MINT}`);
  const usdc = publicKey(process.env.TEST_USDC_MINT!);

  // 4. fund treasury
  const [ata] = findAssociatedTokenPda(umi, { mint: usdc, owner: treasury });
  await createIdempotentAssociatedToken(umi, { owner: treasury, mint: usdc, ata }).sendAndConfirm(umi);
  const have = (await fetchToken(umi, ata)).amount;
  if (have < USDC_TO_MINT) {
    await mintTokensTo(umi, { mint: usdc, token: ata, amount: USDC_TO_MINT - have }).sendAndConfirm(umi);
    console.log(`4. Minted test USDC to the treasury (now 100,000).`);
  } else console.log(`4. Treasury holds ${Number(have) / 1e6} test USDC.`);

  // 5. claims collection
  if (!process.env.OWED_CLAIM_COLLECTION) {
    const collection = generateSigner(umi);
    const app = (process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/$/, "");
    await createCollection(umi, { collection, name: "Owed Claims", uri: `${app}/api/claims/collection` }).sendAndConfirm(umi);
    setEnv("OWED_CLAIM_COLLECTION", collection.publicKey.toString());
    console.log(`5. Created "Owed Claims" collection ${collection.publicKey}`);
  } else console.log(`5. Claims collection exists: ${process.env.OWED_CLAIM_COLLECTION}`);

  // 6. demo claimant (scripts only; clearly a demo wallet)
  mkdirSync(".keys", { recursive: true, mode: 0o700 });
  const f = process.env.OWED_DEMO_KEY_FILE || ".keys/demo-claimant.json";
  if (!existsSync(f)) writeFileSync(f, JSON.stringify(Array.from(createUmi(rpcUrl()).eddsa.generateKeypair().secretKey)), { mode: 0o600 });
  const demo = umi.eddsa.createKeypairFromSecretKey(Uint8Array.from(JSON.parse(readFileSync(f, "utf8"))));
  console.log(`6. Demo claimant wallet (devnet, scripts only): ${demo.publicKey}`);
  void some;
  console.log(`\nDone. ${process.env.OWED_ENV_FILE || ".env.local"} now has TREASURY_SECRET_KEY, TEST_USDC_MINT, OWED_CLAIM_COLLECTION.`);
}

main().catch((e) => {
  console.error("Setup failed:", e instanceof Error ? e.message : e);
  process.exit(1);
});
