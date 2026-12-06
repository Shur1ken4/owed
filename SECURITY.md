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
7. **Caps:** bid ≤ per-claim cap, ≤ treasury balance, and a daily payout cap. Fail closed.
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
