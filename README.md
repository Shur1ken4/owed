# Owed — get paid today for money you lost in a hack

[![CI](https://github.com/Shur1ken4/owed/actions/workflows/ci.yml/badge.svg)](https://github.com/Shur1ken4/owed/actions/workflows/ci.yml)

When a crypto protocol is hacked, victims are left holding a **claim**: a right to maybe get some money back, someday.
Recovery can take years and pay cents on the dollar. **Owed lets victims prove their loss, see what the claim is worth,
and sell it in about a minute** — to Owed's instant bid, or to anyone via a shared **Blink**. Every loss is rebuilt from
the chain and **priced at the moment of the hack with CoinGecko data**, and every Claim Passport is
**post-quantum signed** and recorded on Solana so the proof outlives today's cryptography.

> **Devnet demo.** Payouts are in Owed's own *test USDC* (worthless). Not financial advice. Not a legal transfer of claims.

- **Live app:** _LIVE_URL_ (Solana devnet)
- **Demo video (3 min):** _VIDEO_URL_
- **Track:** Long Tail — Trading & Financial Markets (CoinGecko API × Solana)

| Recovery Outlook | Sell or list a claim | Verify a passport |
|---|---|---|
| ![Recovery outlook](docs/screenshots/outlook.jpg) | ![Claims board](docs/screenshots/board.jpg) | ![Verify](docs/screenshots/verify.jpg) |

---

## The finding: when does a fast sale beat the DEX?

A victim holding a recovery token can already sell it on a DEX. So is an instant bid ever better? With live
CoinGecko/GeckoTerminal data for Drift's DFX (data at 2026-12-09 23:39 UTC, about 1.9¢ per $1 of claim, ~$35k of active
pool liquidity; reproduce with `npx tsx scripts/finding.ts`):

| Verified claim | Owed instant bid | Selling DFX on DEX | DEX price impact | Better |
|---|---|---|---|---|
| $6,192 | $107.04 | $118.73 | 1.5% | DEX |
| $69,644 | $1,203.98 | $1,246.93 | 8.0% | DEX |
| $250,000 | $4,321.91 | $3,779.14 | 22.3% | **Owed** |
| $1,000,000 | $17,287.66 | $9,178.37 | 52.8% | **Owed** |
| $5,000,000 | $86,438.32 | $14,832.89 | 84.8% | **Owed** |

**Small claims should just sell on the DEX, and Owed says so on screen.** Above roughly $100k of claim, the thin pools
eat the seller, and Owed's bid wins by up to ~6×. For incidents with **no recovery token at all** (most hacks; Slope
and Cetus here), there is no DEX exit, and Owed's bid and the claims board are the only market. Numbers move with the
market; every figure on screen carries its source and timestamp.

**Business model** ([docs/BUSINESS_MODEL.md](docs/BUSINESS_MODEL.md)): sellers pay nothing; buyers on the board pay a 2%
fee inside the same atomic transaction; Owed's pool earns the spread on claims it buys.
**Two-sided onboarding and go-to-market:** [docs/GO_TO_MARKET.md](docs/GO_TO_MARKET.md).

## Try it in 3 minutes (no wallet needed)

1. Open the live app → **Sell a claim** → pick an incident (Drift is the one with a public demo victim).
2. Connect → choose **Devnet test wallet (this browser)** (a throwaway devnet key in your browser; or use Phantom on devnet).
3. Pick **"Try the demo with a real victim's public loss"** → *Check the loss* → *See my offer*.
   You see the loss priced at the hack minute (CoinGecko), Owed's instant bid vs. selling the recovery token on the DEX.
4. **Accept** → one Solana transaction: the claim NFT goes to Owed, test USDC comes to you. Explorer links are shown.
5. Or **List it instead** → set a price → share the **Blink**. On the [claims board](/board), any wallet can tap
   *Get 1,000 test USDC (free)* and **buy** a listed claim in one transaction.
6. Open **Verify a passport** → watch the Falcon-512 signature and the on-chain memo verify in your browser →
   **Try to tamper** and watch it fail.

### Judging criteria → where to see it

| Criterion | Where in Owed |
|---|---|
| Usefulness | Hack victims get paid now instead of waiting years; Recovery Outlook shows what a claim is really worth (`/hack/drift`) |
| CoinGecko data at work | Loss priced at the exact hack minute; stolen funds valued live in attacker wallets; recovery-token DEX liquidity and slippage drive the bid ([table below](#how-the-coingecko-api-is-used)) |
| Execution | Runs end to end on devnet; 110+ unit tests; scripted attack suites (`scripts/http-*.ts`); [SECURITY.md](SECURITY.md) |
| Solana integration | Claim NFTs (Metaplex Core), atomic two-signer sale, escrowed P2P purchase, SPL Memo anchors, Solana Actions/Blinks |
| Design & demo | IOU-ticket UI with a PAID stamp, a receipt-tape ticker of real incidents and subtle motion (off under "reduce motion"); every number shows its source; mobile-friendly. Self-review: [docs/JUDGE_REVIEW.md](docs/JUDGE_REVIEW.md) |

---

## How the CoinGecko API is used

Every USD number in Owed comes from CoinGecko (Analyst plan; the keyless public API works with limits) and is labelled
"Data provided by CoinGecko" / "On-chain data provided by GeckoTerminal" where it is shown.

| Endpoint | What it powers | Where in the UI |
|---|---|---|
| `/coins/{id}/market_chart/range` | Price of each lost asset **at the hack minute** (nearest point to the incident timestamp); protocol-token price at the hack | Claim Passport, Recovery Outlook |
| `/coins/markets` | Protocol token now: price, market cap, drawdown since the hack | Recovery Outlook → protocol health |
| `/simple/price` | Live SOL / ETH prices for native coins in attacker wallets | Stolen-funds tracker |
| `/onchain/wallets/{address}/balances` | What the attacker wallets hold **now** (EVM and Solana) | Stolen-funds tracker |
| `/onchain/networks/{network}/wallets/{address}/transfers` | Recent token movements out of attacker wallets (30-day window) | Stolen-funds tracker |
| `/onchain/networks/solana/tokens/{address}/pools` | Recovery-token (e.g. DFX) pools: liquidity, volume, price → market-implied recovery rate and DEX exit value | Recovery Outlook, instant bid, "Owed vs DEX" |
| `/onchain/networks/solana/tokens/{address}/info` | Token metadata and GT Score for the recovery token; long-tail token info in wallet-drain losses | Recovery Outlook, loss check |
| `/onchain/networks/solana/pools/{pool}/ohlcv/minute` | Price of long-tail Solana tokens (no CoinGecko coin id) at the hack minute | Loss check (wallet drains) |

All calls go through one server-side client (`lib/coingecko.ts`): input validation, exponential backoff on 429,
call counting, and a cache (historical prices are cached forever once settled; live data for minutes).
The API key never reaches the browser.

**Instant-bid model** (`lib/pricing`, unit-tested, every input shown on screen):
`fair value = verified loss × blend(expected recovery rate, market-implied rate)`; `bid = fair value × (1 − risk discount)`,
capped by the pool and by a market-spread guard so Owed never bids above what the recovery token sells for.
Probabilities are visible **assumptions**, not facts.

## How Solana is used

- **Claim token:** one Metaplex Core NFT per claim, in the "Owed Claims" collection (Owed is update authority, so a holder can't edit their loss).
- **Atomic sale:** one transaction, two signers — the victim sends the claim NFT to Owed, Owed's treasury sends test USDC. The server checks the exact instruction list against an allow-list and simulates it before the treasury signs.
- **Listings + Blinks:** listing moves the NFT into Owed's escrow; a buyer's single transaction pays the seller and receives the NFT. Exposed as **Solana Actions** (`/api/actions/claim/{id}`, `public/actions.json`) so a claim can be bought straight from a Blink, with action chaining to confirm the purchase.
- **Passport anchors:** every Claim Passport fingerprint is written on-chain as an SPL Memo `owed:passport:v1:<sha256>`.
- **Loss proof:** victims' transactions are read from Solana RPC; Drift claims are verified against the official DFX recovery-token distribution.
- **Devnet only:** a hard guard (RPC URL **and** genesis hash) refuses any write off devnet.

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
- Incidents: Drift (protocol snapshot proof via DFX), Slope wallet drain (on-chain tracing), Cetus (Recovery Outlook only — no automatic proof on Sui yet).
- Demo claims use the losses of real, public victim wallets and are labelled DEMO.
- Without a CoinGecko key, historical prices older than 365 days are unavailable and shown as such (never invented).

## Built during the hackathon

All code in this repository was written during the Long Tail hackathon (first commit: Dec 6, 2026); see the git history.

## Data sources & attribution

Prices and on-chain market data: [CoinGecko API](https://www.coingecko.com) and GeckoTerminal. Incident facts and attacker
addresses: the sources linked in each `lib/hacks/data/*.json` file (official post-mortems, ZachXBT, Rekt, The Block).
