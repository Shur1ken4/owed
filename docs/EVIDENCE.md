# Evidence: every claim, the code behind it, and proof you can check

For judges and reviewers: each row is a claim Owed makes, the file that implements it, and a way to check it yourself.
Checked on **Dec 13, 2026**. Devnet transactions open on the Solana explorer (devnet history can be pruned over time).

## On-chain proof (Solana devnet)

| What it proves | Transaction | Signers | Programs |
|---|---|---|---|
| **Atomic sale** (claim OWED-0038): in one transaction the victim sends the claim NFT to Owed and Owed's treasury pays test USDC. Two signers, all or nothing | [`2AKoiaieCz…`](https://explorer.solana.com/tx/2AKoiaieCzEJUZi55LsvTQwvNi1XZFEr8WPNiHkFSkMj7ruU6ZhQmHHMrpfqQwjDcza6drVw8VmfoDfaVfk9UJCN?cluster=devnet) | victim `2o98dX…`, treasury `HXecB8…` | Metaplex Core, SPL Token, Associated Token |
| **Peer-to-peer buy** (claim OWED-0032): in one transaction the buyer pays the seller 42.50 test USDC plus Owed's 0.85 fee (exactly 2%) and receives the claim NFT out of escrow | [`2Jdw81GF3E…`](https://explorer.solana.com/tx/2Jdw81GF3EiCUaGRzoGqzASPQP8exZEuCY9hCsmLtqviZiAQQKBYMYUhhyVW5TA3vHem9KiSxLu12bM6WVML5Sb4?cluster=devnet) | buyer `9Mipm4…`, escrow `HXecB8…` | Metaplex Core, SPL Token, Associated Token |
| **Claim token minted** (claim OWED-0039) into the "Owed Claims" collection | [`K9abzEdnfk…`](https://explorer.solana.com/tx/K9abzEdnfkCaYr2m9MqtTQzLjTLnyTfY48oDBCNmYvSKhjTJcadk1gmrrX1yosAE5cmD4W7BjJYf7WUwi4abjtG?cluster=devnet) | treasury, new asset | Metaplex Core |
| **Listing** (claim OWED-0039): the seller moves the claim NFT into Owed's escrow at their own price | [`49sWViYPSd…`](https://explorer.solana.com/tx/49sWViYPSdN8oK4YpzUGVmYYC6n9ySJLsprTFg1vDLHzZvo7PUbkwGKsp8V9GGpecZwBJ2LeCGKRcMJH9g1WDwcK?cluster=devnet) | seller `8XGXtP…` | Metaplex Core |
| **Claim Passport anchored** (PP-2c8d205e0eed7e83): memo `owed:passport:v1:<sha256>` written by Owed's treasury | [`5w4iD5mx4p…`](https://explorer.solana.com/tx/5w4iD5mx4pvZkzcEqp8fiv3BX3NE5RHS2BLh5arEzVy8D4qd9HEW7eMbZkFnN1wF4UPpvW171CnBykceKtCEwyw8?cluster=devnet) | treasury `HXecB8…` | SPL Memo |

Owed's devnet treasury: [`HXecB8D7kwYnvuH42kc11aAqR1erqGexrLqWrF7qbNHk`](https://explorer.solana.com/address/HXecB8D7kwYnvuH42kc11aAqR1erqGexrLqWrF7qbNHk?cluster=devnet).

## Claim → code → how to check

| Claim | Code | Check it |
|---|---|---|
| Each lost asset is priced at the **minute of the hack** with CoinGecko | `lib/coingecko.ts` (`marketChartRange`, `closestPoint`), `lib/loss/driftSnapshot.ts`, `lib/loss/walletDrain.ts` (on-chain OHLCV for long-tail tokens) | `npm test` (driftSnapshot, walletDrain tests); Claim Passport shows price, source and timestamp per asset |
| Stolen funds are valued **live** in the published attacker wallets | `lib/pricing/stolenFunds.ts` (wallet balances + transfers endpoints), sources in `lib/hacks/data/*.json` | `/hack/hylo`, `/hack/drift` → "Where the stolen funds are now" |
| A wallet's native coin is never silently missing: when CoinGecko's wallet response has no ETH/SOL row, the on-chain balance (priced by CoinGecko) is added and both sources are named | `lib/pricing/stolenFunds.ts` (`parseBalances().hasNative`, `addNative`) | `lib/pricing/stolenFundsNote.test.ts`; `/hack/drift` → wallet `0x0FE3…B674` data source line |
| The model never counts more stolen money than the attacker kept | `lib/pricing/outlook.ts` (`stolenCountedUsd`, `attacker_take_usd`) | `/hack/hylo`: wallets hold more than the reported take; the page says what the model counts |
| Instant bid: blend of expected recovery and market price, risk discount, never above the market | `lib/pricing/bid.ts` | `lib/pricing/pricing.test.ts` |
| DEX exit value from live pool depth (price impact) | `lib/pricing/dexExit.ts` | `npx tsx scripts/finding.ts` (README table) |
| Risk panel: mark-to-market, model value, scenarios, break-even, exit depth, market-vs-model | `lib/pricing/position.ts`, `components/RiskPanel.tsx` | `lib/pricing/position.test.ts`; any claim page → "Size this position" |
| Holder concentration and 24h buy/sell flow | `lib/pricing/marketRisk.ts`, `components/MarketRisk.tsx` | `lib/pricing/marketRisk.test.ts` |
| One market per hack: price history of a claim, order book (Owed pool's firm bid by size vs victims' asks), recent trades with on-chain times | `lib/market/book.ts` (`buildBook`, `fillsFrom`, `lossBreakdown`), `lib/market/data.ts` (bid ladder = the real offer model and cap; pool OHLCV; `getTransaction` block times) | `lib/market/book.test.ts`; `/board?hack=drift` |
| Listings ranked against the live market | `app/board/page.tsx` | `/board` (sort "Best value vs market") |
| Positions: your book and Owed pool's book, marked to market | `app/positions/`, `app/api/positions/route.ts` | `/positions` |
| Atomic sale: exact instruction allow-list, simulate before the treasury signs | `lib/solana/verifySaleTx.ts`, `lib/solana/atomicSale.ts` | `verifySaleTx.test.ts`, `atomicSale.test.ts`; transaction above |
| Escrowed P2P purchase + Solana Actions/Blinks | `lib/solana/market.ts`, `app/api/actions/claim/[id]/route.ts`, `public/actions.json` | `verifyBuyTx.test.ts`; `npm run test:market` (devnet end-to-end) |
| Claim Passport: canonical JSON → SHA-256 → Falcon-512 → SPL Memo | `lib/passport/canonical.ts`, `lib/passport/pq.ts`, `lib/solana/anchor.ts`, `app/verify/[id]/VerifyPassport.tsx` | `passport.test.ts`, `pq.test.ts`; `/verify/<id>` → "Try to tamper" |
| Writes refused off devnet (RPC URL **and** genesis hash) | `lib/solana/devnetGuard.ts` | `devnetGuard.test.ts` |
| Actions are wallet-signed, single use, 2-minute expiry | `lib/solana/walletProof.ts`, `lib/solana/proofMessage.ts` | `walletProof.test.ts` |
| Every API route validates input and is rate-limited | `lib/http/rateLimit.ts`, zod schemas in `app/api/**/route.ts` | `scripts/http-*.ts` attack suites, [SECURITY.md](../SECURITY.md) |
| CoinGecko calls never hang a page; failures show "unavailable" or the last good value with its own timestamp | `lib/coingecko.ts` (`CALL_BUDGET_MS`, `staleOr`) | `lib/coingecko.test.ts` |
| CoinGecko / GeckoTerminal attribution next to every number | `components/ui.tsx` (`CoinGeckoAttribution`) | any page |

## Reproducibility (checked Dec 13, 2026)

- **Fresh clone, no keys at all:** `npm install` (8 s) → `npm run dev` → every page returns 200 with live CoinGecko data
  from the free public API (`/`, `/hack/drift`, `/hack/hylo`, `/board`, `/positions`, `/claim/new`, `/verify`, APIs).
  Selling and buying additionally need `npm run setup:devnet` and `npm run setup:pq` (README → Quick start).
- **Tests:** `npm test` → 150 unit tests pass; the same run on every push in [CI](../.github/workflows/ci.yml).
- **Production build:** `npm run build` passes (Next.js 16, Partial Prerendering).
