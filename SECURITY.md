# SECURITY.md — Owed threat model and rules

> Read with `CLAUDE.md`. Every feature ships with the tests listed here **before** it is wired to the UI.
> Mindset: assume every request is from an attacker who wants (1) our treasury's USDC, (2) our signing keys,
> (3) a fake or inflated claim, or (4) our CoinGecko quota. Devnet funds are test money, but judges read
> the code: it must be built as if it were mainnet.

Status legend: **done** (built + tested) · **rule** (must be followed when that part is built).

---

## 0. What exists today (Dec 6) — attacked and fixed

| Attack tried | Result before | Fix | Test |
|---|---|---|---|
| Put `?x_cg_pro_api_key=`, `#`, `../`, `%2F` into an address/coin id to steer our paid key to another endpoint | **Got through** | Strict allow-lists (Solana base58, EVM hex, coin id, network id) on every argument + path check in `cgGet` | `lib/coingecko.security.test.ts` |
| Ask for millions of unique URLs to exhaust server memory | **Unbounded cache** | LRU cap (2,000 entries) | same |
| Slow/hung upstream ties up server | **No timeout** | 15s `AbortSignal.timeout` per call | — |
| Mix EVM + Solana in one wallet-balances call (API 400 / quota waste) | Allowed | Rejected client-side | same |
| Commit an API key / keypair / `.env` file | — | Pre-commit `scripts/check-secrets.sh`; whole history scanned clean | manual test (blocked a fake key) |
| Write action against mainnet | — | `assertDevnet()` | `lib/solana/devnetGuard.test.ts` |
| Frame Owed in another site to trick wallet clicks (clickjacking) | Allowed | `X-Frame-Options: DENY`, CSP `frame-ancestors 'none'`, HSTS, nosniff | checked with `curl -I` |
| Known-vulnerable dependencies | 1 critical (dev only, vitest→tinypool) | Upgraded; `npm audit` = 0 | `npm audit` |

### Day 2 (Dec 6) — atomic sale, attacked
| Attack tried | Result | Defence | Test |
|---|---|---|---|
| Inflated amount, USDC to attacker, USDC from another account, claim NFT to attacker, fake asset, treasury moving a claim it holds, USDC without the claim, two USDC transfers, extra SOL drain, unknown program, treasury as fee payer (11 variants) | All refused before signing | `verifySaleMessage` allow-list | `lib/solana/verifySaleTx.test.ts` |
| 20 parallel "sell" calls for one claim | Exactly 1 reservation | Serialised compare-and-set | `lib/claims/store.test.ts` |
| Replay a signed sale on-chain | Network rejects (already processed) | Recent blockhash; NFT already moved | `scripts/devnet-sale.ts` (ran on local validator) |
| Sell again after sold / rebuild ignoring our DB | Refused | Store says `sold`; **chain check** (claimant no longer owns NFT) | same |
| HTTP: wrong wallet, extra `amount` field, path traversal id, non-JSON, 5 KB body, garbage wallet, unknown claim, fake confirm signature, 15-way race, rate-limit | 400/404/409/429, exactly one 200 | zod `.strict()`, size cap, id regex, rate limits, on-chain confirm | manual curl run (see commit message) |
| **Found by the loop:** anyone knowing a victim's public address could call `sell` and lock the claim for 90 s, forever (griefing) | **Got through** | **Wallet proof**: single-use signed message bound to action + claim + wallet, ≤ 2 min old | `lib/solana/walletProof.test.ts` + `scripts/http-sale.ts` (forged proof 401, replay 401) |

### Loop 3 (Dec 6) — full re-review, fixes proven on live devnet
| Finding | Before | Fix | Proof |
|---|---|---|---|
| Devnet guard only read the RPC URL text (`https://proxy/devnet` → mainnet would pass) | Weak | Ask the chain for its **genesis hash**; must equal devnet's (local validator allowed only on localhost) | `devnetGuard.test.ts`; runs before every mint/sale |
| Seller adds a Burn/Freeze/Transfer delegate to the claim NFT, sells, accomplice burns it after Owed pays | **Owed would have paid** | Refuse any claim NFT carrying plugins other than Owed's Attributes | `atomicSale.test.ts` + **live devnet attack** `scripts/attack-devnet.ts` → refused before signing |
| Sale lands on-chain but browser closes before `/confirm` → record stuck "pending"/"open" | Stale record | Chain is the truth: next sell attempt detects NFT with treasury and records `sold (reconciled-from-chain)` | live devnet run (OWED-0004) |
| Huge request body buffered before size check | Memory DoS | `content-length` check + streamed read with hard cap + strict UTF-8 | `respond.test.ts` |
| Wallet-proof replay cache could grow without limit | Memory DoS | Capped at 50k, fails closed | — |
| Two parallel mints could get the same claim id (orphan NFT) | Race | Persistent atomic counter | 30-way parallel test |

Live devnet evidence (Dec 6): sale [`3ZsjqFhb…pYvHXfFU9Ysf`](https://explorer.solana.com/tx/3ZsjqFhbQypAYXfugTFM2aRBaTh7zAFtZxYBCsHAW5dWW3yxz4XMxeqHehromHUJeC8cANu3PdY89gByXpCFrNJJ?cluster=devnet), verified independently via the public devnet RPC: success, exactly 2 signers (claimant + treasury), only ATA + Core + Token programs, claimant +250 test USDC, treasury 99,750.

### Day 3 (Dec 6) — loss engine + Claim Passport, attacked
| Attack tried | Result | Defence | Test |
|---|---|---|---|
| Send our own `totalUsd`/amounts with the passport request | 400 | zod `.strict()`; loss is recomputed server-side from chain + CoinGecko, request carries no numbers | curl run |
| Attacker signs a valid proof for **their own** wallet and asks for a Drift passport | 422 "No verified, priced loss" | Loss must come from an official DFX claim tx (claim program + wallet signed + claim log + DFX delta) or a transfer to a **published** attacker address | `driftSnapshot.test.ts` (real mainnet fixture), `walletDrain.test.ts`, live curl |
| Ask for a passport for a real victim's address without their key | 401 | Wallet proof (`create-claim`), single-use, ≤ 2 min | live curl (forged signature) |
| **Found by the loop:** the same victim re-requests → new timestamp → new hash → unlimited passports for one loss (double-selling) | **Got through** | One passport per (incident, wallet) index, serialised `putIfAbsent`; repeat requests return the existing passport | `lib/passport/store.test.ts` (20-way race → 1 winner) |
| Path tricks / script in `hack`, `wallet`, passport id | 400/404 | Regex allow-lists before any lookup or RPC | live curl |
| Hammer the loss preview (each call = mainnet RPC + CoinGecko) | 429 after 6/min/IP | Rate limit + 5-min result cache (max 500) + RPC method allow-list, max 10 signature pages / 100 txs per wallet | live curl |
| Tamper with a stored passport | Detected | Canonical JSON (sorted keys, NFC, numbers as strings) + SHA-256; one-character change → different hash | `passport.test.ts` (incl. independent node:crypto check) |
| Guess a price when CoinGecko has none | Never | Unpriced assets are excluded from the total and listed as warnings ("not guessed") | `walletDrain.test.ts` |

Real victim check: Drift victim `D81bh…X8Fx` → 14.318382 USDT × $0.999708 (CoinGecko, nearest point to Drift's 16:06 UTC oracle time) = **$14.31**, source tx `4bgR7WGp…`.
Not yet proven end-to-end: the *successful* passport creation over HTTP needs a real victim's wallet signature (we don't hold one); the logic is unit-tested and the 422/401 paths are proven live.

### Day 4 (Dec 6) — Recovery Outlook + instant bid, attacked
| Attack / finding | Before | Fix | Test |
|---|---|---|---|
| **Found on live data:** the largest DFX pool by listed liquidity (Raydium CLMM, $169k) had **0 trades in 24h** and a stale price ~3× the real market → Owed's bid would have been ~3× too high | **Wrong number** | Only *active* pools count (≥ 5 trades/24h and ≥ $1k liquidity) for price and depth; stale pools shown but ignored | `pricing.test.ts` |
| Pump one thin pool to raise Owed's bid | Possible | Market price = **lowest** active-pool price | `pricing.test.ts` |
| Buy the recovery token cheap on a DEX and sell the same exposure to Owed (arbitrage) | Possible (model bid ≈ 9¢/$ vs DFX 1.7¢) | Bid never above market price × (1 − 10% spread) | `pricing.test.ts` |
| **Double-sell:** a Drift victim sells their DFX on a DEX, then sells the same loss to Owed | **Possible** | Claim Owed pays for = min(verified loss, DFX **still held** on mainnet × $1) | `pricing.test.ts` + live quote (victim D81bh → capped to $14.31) |
| Tamper with assumptions (`riskDiscount=0`, `pFunds=5`, `usd=1e99`, negatives) | — | Strict regex + range checks; riskDiscount ≥ 0.1; custom assumptions are marked `custom`, never used for a sale | live curl (400s) |
| Hammer the outlook/quote (each call = CoinGecko + RPC) | — | 60 s shared memo per hack + 30/min/IP | live curl (429 after 30) |
| Attacker wallets: show a guessed value when data is missing | — | Each wallet is `all_tokens` / `native_only` / `unavailable`, never guessed; coverage shown | `outlook-check.ts` |

### Known residual risks (accepted for the demo, fix before any mainnet)
- `stream-json` / `uuid` advisories inside `@solana/web3.js@1` → `jayson`: not reachable (web3.js uses jayson's browser client; only `uuid.v4` is called). No upstream fix.
- Rate limits, wallet-proof replay cache and the claim store are **in-memory/file per server instance**. On Vercel they must move to KV (atomic `SET NX` for reservations) — scheduled for Day 8 deploy.
- Locally `x-forwarded-for` is client-controlled; on Vercel we read `x-vercel-forwarded-for` / `x-real-ip` (platform-set).
- **Rule for claim minting (Day 5):** the stored bid must come from `computeBid` with `DEFAULT_ASSUMPTIONS`, the server-computed loss, and the still-held recovery-token cap — re-checked at sale time. The DEX-exit model is a constant-product *estimate* (concentrated-liquidity pools behave differently) and is labelled so.
- First passport wins: if a wallet_drain victim later finds more evidence, the passport isn't re-issued yet (manual review path later).
- Loss reads use a public mainnet RPC (read-only, method allow-list). For the deployed demo use a keyed RPC in `SOLANA_MAINNET_RPC_URL`.
- `/api/claims/[id]/metadata` and the claim record are public by design (claims are meant to be shown); no personal data is stored.

---

## 1. Keys and secrets — **rule**
- Server-only secrets: `COINGECKO_API_KEY`, `TREASURY_SECRET_KEY`, `OWED_PQ_SECRET_KEY`. Only read in `app/api/**`, `lib/**` server code and `scripts/**`. Never in a file with `"use client"`, never behind `NEXT_PUBLIC_`.
- Add `import "server-only"` to every module that reads a secret (build fails if a client component imports it).
- Errors returned to the browser are generic ("Something went wrong, try again"); details only in server logs, and logs never print secrets or full transactions.
- Treasury holds only what the demo needs (e.g. 100k test USDC). Separate keypairs for treasury and memo anchoring if practical.

## 2. Atomic sale `POST /api/claims/[id]/sell` — the highest-risk endpoint — **rule**
The treasury key co-signs a transaction that pays USDC out. An attacker wants it to sign *anything else*.
1. **The server builds the whole transaction.** It never signs a transaction (or instructions) sent by the client. The client sends only `claimId` and its wallet public key.
2. **Exact instruction allow-list**, checked right before signing: (a) claim-token transfer claimant→treasury, (b) create-ATA-idempotent for the claimant's USDC (if needed), (c) USDC transfer treasury→claimant of exactly the stored bid, (d) optional compute-budget. Nothing else. Amount, mints and accounts come from the database, not the request.
3. **The claimant is the fee payer**, not the treasury (stops attackers draining treasury SOL with failed transactions).
4. **Recent blockhash only — never durable nonces.** A partially signed transaction must expire in ~60–90s. (The Drift hack itself was done with pre-signed durable-nonce transactions.)
5. **One sale per claim:** state machine `open → pending(until blockhash expiry) → sold`, with an atomic compare-and-set in the store. Mark `sold` only after confirming the transaction **on-chain** (signature status + the expected balance changes), never because the client says so.
6. **Simulate before returning**; refuse if simulation fails or shows unexpected balance changes.
7. **Caps:** bid ≤ per-claim cap, ≤ treasury balance, and a global daily limit on instant sales (`lib/http/dailyCap.ts`). Fail closed.
8. Rate-limit per IP and per wallet. `assertDevnet()` first.
- Tests: tampered amount, swapped mint, extra instruction, replay of a signed tx, double-sell race (two parallel requests), expired blockhash, wrong owner of the claim token.

## 3. Claims and Claim Passports — **rule**
- **Prove wallet ownership** before creating a claim: Sign-In-With-Solana message (domain + nonce + expiry, nonce single-use). A judge can *view* a passport for any address, but only the owner can *sell*.
- **No double claims:** one claim per (hack, loss wallet). For recovery-token hacks (Drift), the thing sold is the DFX itself (or a devnet mirror of it, clearly labelled), so the loss can't be sold twice.
- Loss numbers are computed **server-side** from chain data + CoinGecko; the client never supplies amounts or prices.
- **The server never signs content supplied by a client** (no "signing oracle"). It signs only the canonical passport it built itself.
- Canonical JSON: sorted keys, numbers as fixed-precision strings, NFC-normalised strings, UTF-8. Test: same input → same hash; any one-character change → different hash.

## 4. Post-quantum signatures and `/verify` — **rule**
- Sign `"owed:passport:v1:" + sha256(canonical_json)` with Falcon-512 (`@noble/post-quantum`); fallback ML-DSA-44.
- `/verify` checks against the **published** Owed public key (`/.well-known/owed-pq-key.json`, README, and pinned in the page bundle) — **never** a key embedded in the passport being verified (an attacker would just ship their own key).
- Memo anchor `owed:passport:v1:<hash>` from the treasury/anchor key; verify page checks the memo text and signer match.
- Tests: sign→verify ok; tamper one digit → fail; swap public key → fail; wrong domain prefix → fail.
- Wording: "post-quantum signed Claim Passport". Never "quantum-safe app".

## 5. Blinks / Solana Actions — **rule**
- CORS `*` headers **only** on `/api/actions/**` and `actions.json`, as the spec requires. Not site-wide.
- `account` in POST body: validate as a real Solana public key; reject otherwise.
- Purchase tx follows every rule in §2 (server-built, allow-listed, buyer is fee payer, recent blockhash, one sale per listing, confirm on-chain).
- Ask price comes from the listing store, never the request. Listing can be cancelled only by its owner (signed message).

## 6. Web app — **rule**
- Never `dangerouslySetInnerHTML` with data from APIs, chain, or users (token names can contain HTML).
- External links (sources, explorers) only if `https:`; `rel="noopener noreferrer"`.
- Token images from the API: `next/image` with an explicit `remotePatterns` allow-list (CoinGecko / GeckoTerminal CDNs).
- Every API route: validate input with zod; rate-limit anything that calls CoinGecko or Solana RPC (protects the 500k-call quota).
- Before the wallet signs, show in plain words what the transaction does (what leaves, what arrives).
- Storage (Vercel KV or similar): server-only token; no public write endpoints without the checks above.

## 7. Pre-submission checklist (Day 8)
- [ ] `npm test`, `npm run lint`, `npx tsc --noEmit`, `npm audit` all clean
- [ ] `npm run secrets:scan` + scan of full git history clean
- [ ] Grep client bundle (`.next/static`) for secret env names/values: none
- [ ] Manual attack run on the live site: tampered sell request, double-sell, replay, injection in every input
- [ ] Mainnet RPC set by mistake → every write refuses

## Day 5 (part 1) — universal registry, landing + Recovery Outlook pages

| Attack / failure | Result |
|---|---|
| Ask for a bid / loss / passport on an incident Owed can't verify (Cetus, Sui) | 422 before any proof is consumed or data fetched — no guessed prices |
| Wallet with >10k later transactions (old incident) | Scan reports "incomplete" in the passport warnings instead of silently claiming "no loss" |
| Recovery-token account with >200 transactions | Oldest kept (the claim is the first event) + warning — previously the claim could be dropped |
| Keyless server, incident older than 365 days | Prices shown as Unavailable with the reason (CoinGecko free-API limit), never estimated |
| Recently-revised CoinGecko history (≤ 2 days old) | No longer cached forever |
| `/hack/<unknown>` or traversal in the id | Not-found page (streamed, `noindex`); ids only come from the registry |
| Fake numbers on the landing sample ticket | Sample is a labelled hypothetical $10,000 claim priced by the live model; "Unavailable" if data fails |
| Dead nav links to unbuilt pages | Removed until those pages exist |

## Day 5 (part 2) — claim minting + the victim flow in the browser

Scripted (`scripts/http-claim.ts`, `scripts/http-sale.ts`) from a fresh 0-SOL devnet wallet, then clicked through in the browser.

| Attack / failure | Result |
|---|---|
| Claim a victim's loss by putting their address as `wallet` (no key) | 401 — proof must be signed by `wallet` |
| Demo with an address that isn't a published demo victim | 400 |
| Claim on an incident without loss proof (Cetus) | 422 before the proof is consumed |
| Smuggle `bidUsd` / any amount in the body | 400 (strict schema — amounts never come from the client) |
| Real claim for a wallet that was never hacked | 422 "no verified, priced loss" |
| Create the same claim twice / in parallel | Same claim id returned; index reserved before minting (one per passport, one demo per incident + wallet) |
| Sell recovery tokens after the claim is minted, then sell the claim | Sale re-checks still-held tokens on mainnet → 409 |
| Forged / replayed sell proof, second sale | 401 / 401 / 409 (unchanged from Day 2) |
| Switch wallets mid-flow | Flow resets to step 1 (no mixing two people's claims) |
| Fresh wallet with 0 SOL can't pay the sale fee | Treasury tops up 0.02 devnet SOL once per new claim (only if balance < 0.01) |

Browser result: demo claim OWED-0006 (real Drift victim `6Kbv…4kGu`, verified loss $6,192, still holds its DFX) → bid $105.80 → one transaction: claim NFT to treasury, 105.80 test USDC to the wallet (checked on-chain: 0 → 105.8; treasury 99,144.2 → 99,038.4).

Residual risks:
- **Demo claims are real devnet mints with test USDC.** Anyone can mint one demo claim per incident per wallet; a script with many wallets could drain test USDC (worthless) and devnet SOL top-ups. Acceptable for a devnet demo; per-IP and per-wallet rate limits slow it. Mainnet would have no demo path.
- **Devnet test wallet** keeps a throwaway key in `localStorage` (any script on the origin could read it). Labelled "devnet only — never send real funds"; Owed's CSP blocks framing; no third-party scripts are loaded.
- `npm audit`: 2 moderate advisories in transitive deps of `@solana/web3.js` v1 (`stream-json` parser filters, `uuid` buffer bounds) — Owed doesn't use those code paths with untrusted input.
- The preview offer can differ slightly from the locked offer (prices move between steps); the wallet shows the exact USDC amount before signing, and the server-locked bid is the one paid.

## Day 6 — post-quantum signed Claim Passports + /verify

Unit tests (`lib/passport/pq.test.ts`, `lib/passport/pqServer.test.ts`), on-chain checks, and the browser.

| Attack / failure | Result |
|---|---|
| Change the passport body (e.g. loss ×10) and present it as genuine | /verify: fingerprint ✕, Falcon signature ✕, on-chain memo ✕ → "Invalid" (the "Try to tamper" button shows this live) |
| Flip one bit of the signature / sign with another Falcon key | Rejected (unit tests) |
| Garbage input (bad base64, short key, malformed hash) | `verifyPassportSignature` returns false, never throws |
| Deploy with a secret key that doesn't match the published public key | Server refuses to sign (self-test on load) — no passport is ever signed with an unpublished key |
| No key configured | Refuses to sign; passport stays usable with signature "pending" (never a fake signature) |
| Edit `passports.json` on the server, then seal it | Seal refuses: stored hash ≠ recomputed hash |
| Someone else posts a memo with the right hash | /verify requires the memo tx to be signed by Owed's treasury (published address) |
| Devnet RPC busy or transaction pruned | Shown as "can't check yet" (pending), never as "Valid" and never as forged |
| Parallel requests double-anchor a passport | One seal per passport at a time (in-process lock); only missing parts are filled |
| Passport ids in URLs (`../../etc`, junk) | Strict `PP-` + 16 hex regex before any lookup |
| Secret key reaching the browser | `pqServer.ts` throws if loaded in a browser; client code imports only `pq.ts` (verify-only); built bundles contain no `OWED_PQ_SECRET` / `TREASURY_SECRET` |

Bug found and fixed: Metaplex `addMemo()` borsh-encodes the text, so the on-chain memo had 4 hidden length bytes in
front ("Q\0\0\0owed:passport…"). Owed now writes the memo instruction itself (raw UTF-8); the bad anchor was replaced.

Residual risks:
- /verify trusts the public key served by Owed's own server. Cross-check the key id against the README (git history)
  and the anchor signer against the published treasury address.
- `@noble/post-quantum` implements Falcon round 3, not the final FN-DSA standard; unaudited library. ML-DSA-44 is the fallback.
- Devnet history can be pruned; a years-old anchor may not be retrievable from public devnet RPCs (mainnet would fix this).
- A not-found passport page returns HTTP 200 with a "not found" message (Next.js streaming); the API returns 404.

## Day 7 — listings, claims board, "Sell my claim" Blink

Design: **escrow**. Listing moves the claim NFT into Owed's treasury (seller signs; treasury signs nothing). A buy is ONE
transaction signed by buyer + treasury: buyer's test USDC → seller, NFT escrow → buyer. The treasury co-signs only after
`verifyBuyMessage` (allow-list, unit-tested) and a simulation. No reservation is needed for buying: once the NFT leaves
escrow, every other outstanding buy transaction fails on-chain, payment included.

Scripted end-to-end on devnet (`scripts/http-market.ts`, fresh wallets) — all pass:

| Attack / failure | Result |
|---|---|
| List someone else's claim / proof for another action / ask above the verified claim / ask as text / sub-cent ask | 403 / 401 / 400 / 400 / 400 |
| Accept Owed's instant offer while the claim is listed or being listed | 409 |
| **Pass the escrow (listing) tx off as an instant sale via `/confirm`** | 409. *Found while reviewing this day: before the fix this marked a listed claim "sold to Owed" and stranded it. `/confirm` now requires an instant sale in progress and a tx that moved treasury USDC; `markSold` refuses listed/bought claims.* |
| Delist by a stranger / after the claim was bought | 403 / 409 |
| Buyer pays less, pays someone else, makes the treasury pay USDC/SOL/rent/fees, takes a different NFT, sends the NFT elsewhere | Refused by `verifyBuyMessage` (unit tests) |
| Seller buys own listing, junk account, buyer without funds | 400 with a clear message |
| Two buyers sign at the same time | Second tx fails on-chain (atomic); seller paid once |
| Buy after sold / instant-sell after P2P sale | 409 / 409 |
| Fake "done" callback crediting another wallet | 409 — the chain must show the NFT with that wallet |
| Faucet drain | 1 drip per wallet per UTC day, 10/hour per IP, 150/day global; failed drips don't burn the wallet's turn |
| Treasury drain with thousands of fresh wallets (Dec 9 audit) | Global UTC-day budgets: 200 demo claims (each mint costs treasury SOL), 1,000 real claims, 150 instant sales (`lib/http/dailyCap.ts`, tested). Before this, only per-IP/per-wallet limits existed, and the "daily payout cap" in §98 wasn't implemented |
| Passing off another tx as an instant sale (Dec 9 audit) | `/confirm` now also requires the claimant's test-USDC balance to have risen by exactly the stored bid in that tx (`tokenDelta`, tested; e2e `scripts/sale-e2e.ts`) |
| Marketplace fee tampering (Dec 9) | Buy tx must contain exactly one USDC transfer of the ask to the seller and exactly one of the 2% fee to Owed's account; anything else is refused before the escrow co-signs (`verifyBuyMessage` tests) |
| Seller sold the recovery tokens behind the claim after listing | Re-checked at buy time → 409 |
| "Register your loss" for someone else's wallet (Dec 13) | 401 — wallet must sign `Owed: register hack:<id>`, bound to that incident, single-use, 2-min expiry (tested; forged signature → 401 on the live route) |
| Inflating the "registered" count / reported total (Dec 13) | One entry per wallet per incident (re-registering updates, never duplicates); loss above the incident's total → 400; 5 posts/min/IP; shown publicly only as a count and a "Self-reported" total, never as verified loss |
| Script/HTML or contact-scraping via the register form (Dec 13) | Handle must match `@?[A-Za-z0-9_]{2,32}` (else 400); strict body (extra fields → 400); contacts are never returned by any endpoint |

Also fixed while testing: the JSON store treated a stored `0` as "missing" (crashed the faucet counter; regression test
added); a wallet could only ever get ONE demo claim per incident, so choosing the second demo victim silently returned
the first victim's claim (now one demo claim per wallet per victim, and the server refuses to return a claim for a
different loss).

Residual risks:
- Listed NFTs sit in the treasury wallet: a treasury-key compromise exposes escrowed claims as well as the USDC pool.
  Mainnet would use a program-owned escrow (PDA), not a hot wallet.
- Blink POST is unauthenticated (spec): anyone can request a treasury-co-signed buy tx for any account; it is useless
  without that account's signature. Rate-limited per IP and per account.
- Rate limits and the faucet's per-IP limit are per server instance (in-memory) — Day 8 moves them to KV.
- dial.to needs a public HTTPS URL, so the Blink is tested end-to-end locally with the same Action endpoints the site
  uses; the dial.to test happens after deploy.
