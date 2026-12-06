# Day 1 feasibility report (Dec 6, 2026)

Probe: `npm run probe` (public CoinGecko/GeckoTerminal API — Analyst key not yet in `.env.local`).
Registry: `lib/hacks/data/drift.json` (every field sourced; tests in `lib/hacks/registry.test.ts`).

| Question | Answer | Numbers (Dec 6, ~02:00 UTC) |
|---|---|---|
| Value Drift attacker wallets live via CoinGecko wallet balances? | **Pending key.** Endpoint needs Analyst plan. Docs confirm it supports `eth` **and `solana`** (one VM family per call). 4 ETH holding wallets + 2 Solana wallets are sourced in the registry. | — |
| DFX pools, price, liquidity, OHLCV? | **Yes** (works without key) | DFX $0.01675 (≈1.7¢ per $1 of claim); 10 pools; largest DFX/USDT liquidity ≈$169.5k (0 vol 24h), DFX/SOL ≈$15.6k liquidity, ≈$9.9k vol 24h; 30 daily candles; 87 recent trades |
| DFX token health (GT Score, authorities, holders)? | **Yes** via token info | GT Score 54/100; mint authority: none; freeze authority: none; 6,426 holders; top-10 hold 69.8% |
| DFX top holders + holders trend? | **Pending key** (Analyst, beta; Solana max 40 holders) | — |
| Price at an exact past moment? | **Yes** | SOL $83.24 and USDC $0.9998 at 2026-04-01 12:00 UTC. Drift's oracle time is 16:06:00 UTC — the app will use that exact time. |
| Protocol token health (DRIFT)? | **Yes** | $0.1087 on Mar 25 → $0.0431 on Apr 8 → $0.0067 now; mcap ≈$4.9M |
| Solana wallet trades / transfers? | **Pending key.** Transfers cover SPL tokens on Solana; **native SOL not supported** → Solana RPC for SOL. | — |
| DFX mint official? | **Confirmed**: in Drift's official claim app config (dfx.drift.trade), on-chain mint has decimals 6, no mint/freeze authority, supply 298,413,199.63 (burns from redemptions). Not on CoinGecko coins list → use GeckoTerminal data. | |

## Verdict: GO-WITH-CHANGES
- Core data exists and is real: recovery-token market, historical prices, protocol health, sourced attacker wallets.
- Change 1: CoinGecko wallet endpoints **do** support Solana — use them for Solana attacker wallets too (CLAUDE.md updated).
- Change 2 (proposed, needs Shurik's OK): for Drift, the claim *is* DFX — sell DFX (devnet mirror) instead of minting a separate claim NFT; NFT only for hacks without a recovery token.
- Change 3 (proposed): bid ≈ market minus a small spread, and show the size at which Owed beats the DEX (thin pools: ≈$15k–$170k liquidity).
- Blocker to clear: claim the Analyst key (form closes Dec 12, 23:59 UTC), then re-run `npm run probe`.

## Two more hacks (choose before adding)
| Hack | Date | Chain | Loss | Attacker addresses | Recovery |
|---|---|---|---|---|---|
| **Kelp DAO rsETH bridge** | 2026-04-18 | Ethereum / Arbitrum / Unichain | ≈$292M (Chainalysis, QuillAudits) | 8 EOAs, from QuillAudits only | Arbitrum froze 30,766 ETH; "DeFi United" plan; no recovery token |
| **Step Finance treasury** | 2026-01-31 | **Solana** | $27.3M–$40M (rekt.news / CertiK / Step) | 2 Solana wallets, from rekt.news only | ≈$4.7M recovered; Step shut down Feb 23 |
Rejected: Raydium (Jun 2026, only a partial address published), Aquifer, DefiTuna (no addresses).
