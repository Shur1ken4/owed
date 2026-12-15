# Owed — hack claims, priced and traded on Solana

[![CI](https://github.com/Shur1ken4/owed/actions/workflows/ci.yml/badge.svg)](https://github.com/Shur1ken4/owed/actions/workflows/ci.yml)

When a crypto protocol is hacked, victims are left holding a **claim**: a right to some money back, someday. Those claims
are distressed assets. Traditional finance trades them (FTX claims went from ~13¢ to over 100¢ per $1:
[The Block](https://www.theblock.co/news/business/2024-05-08-ftx-creditors-could-recover-118-of-their-money-in-bankruptcy-plan-293188)), but on-chain
there's no place to **find, size, buy and manage** them. **Owed is that market, on Solana.**

- **For traders and treasuries:** compare verified hack claims **against the live market** (best value first), see each
  one's **risk on screen** (live market value, Owed's model value, recovery scenarios, break-even, DEX exit depth,
  holder concentration, 24h sell pressure), buy it in **one atomic Solana transaction** (or from a **Blink**), and
  track your book on **Positions**, marked to the live market.
- **For the supply side (victims):** prove the loss, priced **at the minute of the hack with CoinGecko data**, then sell
  instantly to Owed's pool or list at your own price. Every Claim Passport is **post-quantum signed** and recorded on Solana.

> **Devnet demo.** Payouts are in Owed's own *test USDC* (worthless). Not financial advice. Not a legal transfer of claims.

- **Live app:** https://owed-ivory.vercel.app (Solana devnet)
- **Demo video (3 min):** https://youtu.be/oIlvqayGM-Q
- **Track:** Long Tail — Trading & Financial Markets (CoinGecko API × Solana)

> **Live right now: the Hylo hack (Solana, Dec 11 2026, $9.86M).** Two days after the attack, Owed tracks the
> **~$5.7M still sitting in the attacker's two Ethereum wallets**, valued live with CoinGecko's wallet endpoints, next to
> hyUSD's depeg and a countdown to Hylo's bounty deadline. Hylo depositors can **register their loss** (wallet-signed)
> and are first in line for an offer once the list of affected deposits is confirmed. See it at
> [owed-ivory.vercel.app/hack/hylo](https://owed-ivory.vercel.app/hack/hylo); every fact is sourced in [`hylo.json`](lib/hacks/data/hylo.json).

| Find: one market per hack (Drift) | Order book and recent trades |
|---|---|
| ![Markets: Drift claim price chart, where the money is now](docs/screenshots/board.jpg) | ![Order book: Owed pool bids vs victims' asks, devnet trades](docs/screenshots/orderbook.jpg) |
| **Size: the risk panel on every claim** | **A live incident: Hylo's recovery outlook** |
| ![Risk panel](docs/screenshots/claim.jpg) | ![Hylo recovery outlook](docs/screenshots/outlook.jpg) |

Also: [verifying a Claim Passport in the browser](docs/screenshots/verify.jpg). Screenshots from the production build, Dec 13, 2026.

---

## The finding: when does a fast sale beat the DEX?

A victim holding a recovery token can already sell it on a DEX. So is an instant bid ever better? With live
CoinGecko/GeckoTerminal data for Drift's DFX (data at 2026-12-13 02:13 UTC, about 1.54¢ per $1 of claim, ~$15.7k of
active pool liquidity; reproduce with `npx tsx scripts/finding.ts`):

| Verified claim | Owed instant bid | Selling DFX on DEX | DEX price impact | Better |
|---|---|---|---|---|
| $6,192 | $86.07 | $94.21 | 1.5% | DEX |
| $69,644 | $968.16 | $943.39 | 12.3% | **Owed** |
| $250,000 | $3,475.39 | $2,581.72 | 33.1% | **Owed** |
| $1,000,000 | $13,901.59 | $5,195.07 | 66.4% | **Owed** |
| $5,000,000 | $69,507.95 | $7,118.44 | 90.8% | **Owed** |

**Small claims should just sell on the DEX, and Owed says so on screen.** From a few tens of thousands of dollars of
claim, the thin pools eat the seller: at $1M Owed's bid pays 2.7× the DEX, at $5M almost 10×. The pools got thinner
this week (liquidity ~$35k on Dec 9, ~$15.7k on Dec 13), which moved the break-even down from ~$100k. For incidents
with **no recovery token at all** (most hacks; Slope, Cetus and Hylo here), there is no DEX exit, and Owed's bid and
the claims board are the only market. Numbers move with the market; every figure on screen carries its source and timestamp.

## Why this market, why now

- **Supply keeps coming.** About **$3.4B** was stolen from crypto users and protocols in 2025, the most since 2022
  ([Chainalysis via The Block](https://www.theblock.co/post/382477/crypto-hack-2025-chainalysis)). Every hack leaves victims
  holding a claim, and most wait years. Hylo (Solana, Dec 11 2026) is the newest one on the board.
- **The trade already exists off-chain.** FTX claims went from 8–13¢ per $1
  ([The Block, 2023](https://www.theblock.co/post/202029/ftxs-5-billion-haul-fails-to-boost-price-of-bankruptcy-claims-xclaim-says))
  to 57–73¢ ([BNN Bloomberg, Dec 2023](https://www.bnnbloomberg.ca/crypto-market-bonanza-helps-drive-rally-in-ftx-claim-prices-1.2013973))
  and up to 112¢ by May 2024 ([The Block](https://www.theblock.co/news/business/2024-05-08-ftx-creditors-could-recover-118-of-their-money-in-bankruptcy-plan-293188)),
  with $439M of claims traded on one platform by March 2024
  ([Fortune](https://fortune.com/crypto/2024/03/29/sbf-sam-bankman-fried-bankruptcy-fraud-claims-trading)). Brokers paid most
  for well-documented claims. Owed's Claim Passport is that documentation, signed and anchored on-chain.
- **Why now:** recovery tokens now trade on Solana DEXes (Drift's DFX since Oct 2026), so for the first time a claim has
  a live market price; CoinGecko's on-chain and wallet endpoints make it possible to mark it, size it and see where
  the stolen money is, live. Before that, claims could only be priced by brokers over email.
- **Edge vs a DEX:** size. A $1M claim sold on DFX's thin pools today loses two-thirds of its value to price impact
  ([the finding](#the-finding-when-does-a-fast-sale-beat-the-dex)); Owed's pool and board absorb it in one transaction.

**Business model** ([docs/BUSINESS_MODEL.md](docs/BUSINESS_MODEL.md)): sellers pay nothing; buyers on the board pay a 2%
fee inside the same atomic transaction; Owed's pool earns the spread on claims it buys.
**Two-sided onboarding and go-to-market:** [docs/GO_TO_MARKET.md](docs/GO_TO_MARKET.md).

## Try it in 3 minutes (no wallet needed)

**As a trader (the buy side):**
1. Open the live app → **Markets**. One row per hack (CoinGecko logo, market price, best ask, Owed's bid, stolen funds
   still in attacker wallets). Open **Drift**: a 60-day price chart of a claim (DFX daily close per $1 of claim, with the
   best ask and Owed's bid drawn on it), where the $295M is now, the **order book** (bids = Owed pool's firm instant bid
   by claim size; asks = victims' listings) and **recent trades** (devnet transactions, linked). Below, each listing
   shows ¢ per $1, how far above/below market it is, your all-in cost, P&L at market and break-even, **best value first**.
2. Open a claim → **Size this position**: your cost (ask + 2% fee), break-even recovery, live market value (recovery
   token on DEX, CoinGecko/GeckoTerminal), Owed's model value, recovery scenarios, DEX exit depth, **holder
   concentration** (top 10 wallets hold ~70% of DFX) and **last-24h buy/sell flow** on the deepest pool.
3. Connect → **Devnet test wallet (this browser)** (or Phantom on devnet) → *Get 1,000 test USDC (free)* → **Buy**:
   one transaction moves the USDC to the seller, the 2% fee to Owed and the claim NFT to you.
4. Open **Positions** → your book marked to market and model, with P&L. *Owed pool's book* is the treasury view of every
   claim Owed's pool bought.

**As a victim (the sell side):**
5. **Sell a claim** → pick Drift → *Just trying it out* (a real victim's public loss, labelled DEMO) → *Continue*.
   The loss is priced at the hack minute; the offer shows Owed's bid next to selling the recovery token on DEX and waiting.
6. Take the instant offer (one transaction: claim NFT → Owed, test USDC → you), or **list it at your own price** and share the **Blink**.
7. **Verify** → the Falcon-512 signature and on-chain memo verify in your browser; **Try to tamper** and watch it fail.

### Judging criteria → where to see it

| Criterion | Where in Owed |
|---|---|
| Usefulness | A market for a real, proven asset class (distressed claims) that has no on-chain venue: traders get priced, risk-scored claims; victims get cash now |
| Track: find · size · execute · manage | **Find:** Markets, one per hack: price chart, order book (Owed pool bids vs victims' asks), recent trades; listings ranked against the live market. **Size:** risk panel on every claim. **Execute:** atomic buy / instant sale / Blink. **Manage:** Positions (yours and Owed pool's treasury book) |
| Track example ideas | *"Fees and slippage next to every result"* → Owed bid vs DEX exit with price impact on every offer ([the finding](#the-finding-when-does-a-fast-sale-beat-the-dex)). *"Risk dashboards"* → risk panel + Positions. *"Execution-quality"* → the board shows how far each ask is from the live market before you buy |
| Track lens: numbers right, risk visible | Every number carries its CoinGecko source and timestamp; estimates and assumptions are labelled; the offer screen says when the DEX pays more than Owed; [the finding](#the-finding-when-does-a-fast-sale-beat-the-dex) is reproducible |
| CoinGecko data at work | Loss priced at the exact hack minute; stolen funds valued live in attacker wallets; recovery-token DEX liquidity and slippage drive the bid ([table below](#how-the-coingecko-api-is-used)) |
| Execution | Runs end to end on devnet; 150 unit tests (CI on every push); scripted attack suites (`scripts/http-*.ts`); [SECURITY.md](SECURITY.md) |
| Solana integration | Claim NFTs (Metaplex Core), atomic two-signer sale, escrowed P2P purchase, SPL Memo anchors, Solana Actions/Blinks |
| Evidence | Every claim → the file that implements it → a devnet transaction or test you can check: [docs/EVIDENCE.md](docs/EVIDENCE.md) |
| Design & demo | IOU-ticket UI with a PAID stamp, a receipt-tape ticker of real incidents and subtle motion (off under "reduce motion"); every number shows its source; mobile-friendly. Self-review: [docs/JUDGE_REVIEW.md](docs/JUDGE_REVIEW.md) |

---

## How the CoinGecko API is used

Every market price and live value in Owed comes from CoinGecko (Analyst plan; the keyless public API works with limits)
and is labelled "Data provided by CoinGecko" / "On-chain data provided by GeckoTerminal" where it is shown. Incident facts
(total loss, amounts recovered or pledged) come from the sources linked in each `lib/hacks/data/*.json` file.

| Endpoint | What it powers | Where in the UI |
|---|---|---|
| `/coins/{id}/market_chart/range` | Price of each lost asset **at the hack minute** (nearest point to the incident timestamp); protocol-token price at the hack | Claim Passport, Recovery Outlook |
| `/coins/markets` | Protocol token now: price, market cap, drawdown since the hack | Recovery Outlook → protocol health |
| `/simple/price` | Live SOL / ETH prices for native coins in attacker wallets | Stolen-funds tracker |
| `/onchain/wallets/{address}/balances` | What the attacker wallets hold **now** (EVM and Solana) | Stolen-funds tracker |
| `/onchain/networks/{network}/wallets/{address}/transfers` | Recent token movements out of attacker wallets (30-day window) | Stolen-funds tracker |
| `/onchain/networks/solana/tokens/{address}/pools` | Recovery-token (e.g. DFX) pools: liquidity, volume, price → market-implied recovery rate and DEX exit value | Recovery Outlook, instant bid, "Owed vs DEX" |
| `/onchain/networks/solana/tokens/{address}/info` | Token metadata and GT Score for the recovery token; long-tail token info in wallet-drain losses | Recovery Outlook, loss check |
| `/onchain/networks/solana/tokens/{address}/top_holders` | Holder concentration of the recovery token (top-10 share, largest wallet) → exit-risk rating | Recovery Outlook, risk panel |
| `/onchain/networks/solana/pools/{pool}/trades` | Last-24h buys vs sells on the deepest active pool (direction from token addresses, anomalous trades excluded) | Recovery Outlook, risk panel |
| `/onchain/networks/solana/pools/{pool}/ohlcv/minute` | Price of long-tail Solana tokens (no CoinGecko coin id) at the hack minute | Loss check (wallet drains) |
| `/onchain/networks/solana/pools/{pool}/ohlcv/day` | 60 days of daily closes of the recovery token on its deepest active pool, ÷ $ of claim per token = the price of a claim over time | Markets → price chart |
| `/coins/markets` (`image`, `sparkline`) | Protocol logos on every market, ticket and incident page; 7-day protocol-token line (e.g. hyUSD's depeg) when a hack has no claim token | Markets, incident pages |

All calls go through one server-side client (`lib/coingecko.ts`): input validation, exponential backoff on 429,
call counting, and a cache (historical prices are cached forever once settled; live data for minutes).
The API key never reaches the browser.

**A data check we caught (Dec 13).** CoinGecko's wallet-balances response for one of Drift's four published ETH
holding wallets (`0x0FE3…B674`) listed only dust tokens and **no ETH row**, so the wallet showed $0.11. Ethereum RPC says
it holds about 56,600 ETH (≈ $83M). Owed now checks every wallet response for its native coin; when it's missing, it
reads the native balance from the chain, prices it with CoinGecko `/simple/price`, and names both sources on screen
(`addNative` in [`lib/pricing/stolenFunds.ts`](lib/pricing/stolenFunds.ts), unit-tested). Without this, Drift's
"stolen funds now" would have been about 150× too low.

**Instant-bid model** (`lib/pricing`, unit-tested, every input shown on screen):
`fair value = verified loss × blend(expected recovery rate, market-implied rate)`; `bid = fair value × (1 − risk discount)`,
capped by the pool and by a market-spread guard so Owed never bids above what the recovery token sells for.
Probabilities are visible **assumptions**, not facts.

## How Solana is used

- **Claim token:** one Metaplex Core NFT per claim, in the "Owed Claims" collection. The collection (controlled by Owed) is each claim's update authority, so a holder can't edit their loss; the server refuses any NFT outside it (`lib/solana/atomicSale.ts`).
- **Atomic sale:** one transaction, two signers — the victim sends the claim NFT to Owed, Owed's treasury sends test USDC. The server checks the exact instruction list against an allow-list (`lib/solana/verifySaleTx.ts`) and simulates it before the treasury signs.
- **Listings + Blinks:** listing moves the NFT into Owed's escrow; a buyer's single transaction pays the seller and receives the NFT. Exposed as **Solana Actions** (`/api/actions/claim/{id}`, `public/actions.json`) so a claim can be bought straight from a Blink, with action chaining to confirm the purchase.
- **Passport anchors:** every Claim Passport fingerprint is written on-chain as an SPL Memo `owed:passport:v1:<sha256>`.
- **Loss proof:** victims' transactions are read from Solana RPC; Drift claims are verified against the official DFX recovery-token distribution.
- **Devnet only:** a hard guard (RPC URL **and** genesis hash) refuses any write off devnet.

## Architecture

```
Browser (Next.js App Router, wallet adapter)            Blink clients (dial.to, X)
        │  zod-validated JSON, rate-limited                     │  Solana Actions (GET/POST)
        ▼                                                       ▼
app/api/*  ── server only: CoinGecko key, treasury key, wallet-signed proofs (single-use, 2-min expiry)
   │
   ├── lib/coingecko.ts   one client: input validation, cache (historical forever), 429 backoff, call counting
   ├── lib/hacks/data     one sourced JSON per incident (every number has a URL; unverified is labelled)
   ├── lib/loss           loss proof: protocol snapshot (Drift DFX claims) or on-chain drain tracing (Slope)
   ├── lib/pricing        pure, unit-tested: outlook, bid, DEX exit, risk panel, market-implied recovery
   ├── lib/passport       canonical JSON → SHA-256 → Falcon-512 → SPL Memo anchor
   ├── lib/solana         devnet guard (RPC + genesis hash), tx allow-lists, simulate-before-sign, escrow, Actions
   └── lib/storage/kv.ts  Upstash Redis when hosted (locks, single-use keys), JSON files locally
```

## Post-quantum signed Claim Passports

Claims can take years to pay out, so the proof must stay trustworthy for years. Each Claim Passport is:

1. hashed — SHA-256 of canonical JSON (sorted keys, numbers as decimal strings);
2. signed with **Falcon-512** (`@noble/post-quantum`) over `owed:passport:v1:<hash>`;
3. anchored on **Solana devnet** as an SPL Memo with that exact string, signed by Owed's treasury
   `HXecB8D7kwYnvuH42kc11aAqR1erqGexrLqWrF7qbNHk`.

`/verify/<passport id>` checks all three **in your browser**, with a "Try to tamper" button.
Honest limits: the *passport* is post-quantum signed; the claim token itself uses Solana's normal signatures.
`@noble/post-quantum` implements Falcon round 3 (not the final FN-DSA standard). Devnet history can be pruned.

**Owed's Falcon-512 public key** (also at `/.well-known/owed-pq-key.json`), key id `2cf2199982f23900`:

```
CR296zLZL/Ag9vfSoBNoJEjP2p9ssT700te61AYVypPirxIuLn7eMevnLQHymggCYmOQvVKDRR4cGr3Gwrvp1WVoFTSuFT4ceCBhZiwhdApcQKuFQF2yezo/o5tkQXLwAwi2vXhSAnwhI41OuKqjXKgzXkgB2SgvUMEe5T9tYWziBxlPnlGW4qyqeu1EtvHqouUIc42ElvBAif9HctZDG2SrUOELgYytzH2Sd9Wmwa8K6o3WXeoDdrnU8YbYS7To3bMW2i8TupfL+sh9jgotsxLeTzAWg0MaJCw+MW2kC6BbcQy2AoRIYAfVtdhWFNFU9GVErwHHkn3AN9uSxlDxwTDkIAYupYw3P0UZLcLrR3cn8gJcBpgLlVc0Jol6QusrBBh0CaOkKU54AWCpxtkKJbcIFxduHqSb5BSuy7ExvfYBUgE9jLrXn+nLgJmW0VFMLGKyiLReaVyhwUtEzo2whVRBQI/WoZqgYWDs4nxBTm3kIRkyJrDLC9GmzX2WFHe+ailN8rBwgcU9Mj0y1Twi0pBoe1noybInUKELwBXRNLaYCQ9cf7xoUPgkIi6lgldVKcZLOkTvBkreJ7rCWHbRDVgVEvPSFBcSDaY8gZyjAQyyF8ZWgGyYuXFl6Kj9RibxFi+tgYY5aOBoYXh5er5DPWhwmKDJ5POGD4wadOaREK4QMXLDFYNvpMgCw8mlkh/iV4cLQ0KpaP6LOCcuA9RlW9DmZExB9hMNLKQ+rZRCrgCOj3hW8CXs0zoElmBqKEBvuQBH4G3Zf9kc9ftHqY5SajXZiDO5oShQpU+eLNllIvim8IglsxcP3f5/dStlYQWwItg5V1Bdg2zkKCGo0xRTiDGGllRZIAmE8+vJk1MVZwONQl2mPKIozZr/GEGeazVHbCrk9VAOA9aNwBFxduWehBahFwpMLy6lJ1mjlPO3Qlrbh4jICsD7CFDAzFap8qOSWe5CaCiYasSfpAX8CMUFMApZTTK0gDGVdL8JAwFEs4icMitcpKj4Ozq6iBcW8HyrXp3jHNlcMKsgZSzQhosZY7pkhRSADMvZmdE2tUtefFkBgIkG2fSZBZqkt8Q0GnGyQg4a73SE4HJFLmp8+edbg8QPbThKM7VEYEdBfNgIY9KtiXuyJCQcEESCKvqt9k74+qoaR3V/NXbqahB0PNRIdOdPxSYNKjOEXw9CvYhwj1XW
```

---

## Quick start (run it yourself)

Requirements: Node 20+, npm. Everything runs on Solana **devnet**; nothing costs money.

**Fastest look (1 minute, no keys):** `npm install && npm run dev`, then open http://localhost:3000. Every page works with
live data from CoinGecko's free public API (checked from a fresh clone on Dec 13). Selling and buying need the two setup
steps below.

Full setup:

```bash
git clone https://github.com/Shur1ken4/owed.git && cd owed
npm install
cp .env.example .env.local     # optional: paste a CoinGecko API key (works keyless with limits)
npm run setup:devnet           # creates a treasury, a test-USDC mint and the claim collection on devnet
npm run setup:pq               # creates Owed's Falcon-512 passport-signing key
npm run dev                    # http://localhost:3000
```

If the devnet airdrop is rate-limited, `setup:devnet` prints the treasury address — fund it at https://faucet.solana.com and run it again.

Test wallets:
- **Devnet test wallet (this browser)** — built in, no install. Devnet only; never send real funds to it.
- **Phantom / Solflare** — switch the wallet to *Devnet*. Use "Get 1,000 test USDC" on any listed claim to buy one.

Checks: `npm test` (unit tests) · `npm run test:market` (devnet end-to-end: list, delist, Blink buy, 30 attack checks) ·
`npm run secrets:scan`.

## Assumptions and limits

- Devnet only; payouts in Owed's test USDC. A mainnet version would need legal claim assignment, KYC and a program-owned escrow.
- The bid model's recovery probabilities are Owed's stated assumptions, shown on screen.
- Incidents: Drift (protocol snapshot proof via DFX), Slope wallet drain (on-chain tracing), **Hylo** (Dec 11 2026: live
  stolen-funds tracking and wallet-signed loss registration while Hylo confirms affected deposits), Cetus (Recovery
  Outlook; Sui wallets coming soon). Adding an incident is one sourced JSON file in `lib/hacks/data/` plus one line in `lib/hacks/index.ts`.
- Demo claims use the losses of real, public victim wallets and are labelled DEMO.
- Without a CoinGecko key, historical prices older than 365 days are unavailable and shown as such (never invented).

## Team

Built solo by **Aleksandr ("Shurik")**: six years investing in crypto, in the Solana ecosystem, Superteam Ireland
Student Rep. Built with Claude Code as the engineering pair.

## Built during the hackathon

All code in this repository was written during the Long Tail hackathon (first commit: Dec 6, 2026); see the git history.

## Data sources & attribution

Prices and on-chain market data: [CoinGecko API](https://www.coingecko.com) and GeckoTerminal. Incident facts and attacker
addresses: the sources linked in each `lib/hacks/data/*.json` file (official post-mortems, ZachXBT, Rekt, The Block).
