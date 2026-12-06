# BUILD_PLAN.md — Owed, day by day (Dec 6 → Dec 15, 2026)

> Read `CLAUDE.md` first (the idea, my preferences, hackathon rules, architecture) and `DESIGN.md` (look and screens).
> Each day has: **goal**, **why it matters for judging**, **prompts to paste into Claude Code**, and a **done-when** checklist.
> Deadline: **Tue Dec 15, 23:59 UTC**. We aim to submit by **18:00 UTC Dec 15** to leave buffer.
> Order principle: **riskiest thing first** (the onchain sale), pretty things last.

---

## Key links

| What | Link |
|---|---|
| Hackathon page | https://superteam.fun/earn/hackathon/long-tail |
| Our track (Trading & Financial Markets) — rules, FAQ, submit button | https://superteam.fun/earn/listing/long-tail-trading-and-financial-markets-with-coingecko-data |
| Free Analyst API key form (**by Dec 12, 23:59 UTC**) | https://tally.so/r/4arjxO |
| CoinGecko API docs | https://docs.coingecko.com |
| CoinGecko wallet endpoints (Analyst plan) | https://docs.coingecko.com/reference/onchain-wallets-overview |
| CoinGecko top holders endpoint | https://docs.coingecko.com/reference/top-token-holders-token-address |
| Long Tail Builder Kit, attribution guide, Build with AI guides | Linked from the track page above |
| GeckoTerminal DFX/SOL pool (Drift recovery token) | https://www.geckoterminal.com/solana/pools/FXpsLuNoVKvMzLXmydqduE6xjcx8353GENwwdBcYvutM |
| Post-quantum library (Falcon-512, ML-DSA) | `@noble/post-quantum` on npm (https://github.com/paulmillr/noble-post-quantum) |
| Blueshift Vector (reference for Falcon on Solana — roadmap only, not used in MVP) | https://github.com/blueshift-gg/vector |
| Help | Builders Telegram group (linked on hackathon page); support@coingecko.com for API questions |

---

## Day 0 — Sunday Dec 6 (tonight, ~1–2 h): set up

**Me (Shurik), by hand:**
1. Register on the hackathon page and **claim the free Analyst API key** via https://tally.so/r/4arjxO (must be done by Dec 12; do it now — it arrives by email).
2. Create a GitHub repo `owed` (public) and a Vercel account link.
3. Install Phantom (or Backpack) and switch it to **devnet**; create a second wallet to play the "buyer".
4. Put `CLAUDE.md` and `BUILD_PLAN.md` in the repo root.
5. Write down: did any Owed code exist before Dec 1? (If yes, tell Claude Code — it changes the README.)

**Set up Claude Code's tools (from the track page):**
```bash
npx skills add coingecko/skills -g -y
claude mcp add --transport http coingecko https://mcp.pro-api.coingecko.com/mcp
claude mcp add --transport http coingecko-docs https://docs.coingecko.com/mcp
```

**Prompt 0.1 — scaffold**
```
Read CLAUDE.md and BUILD_PLAN.md fully. Then scaffold the project exactly as in CLAUDE.md section 4:
Next.js (App Router, TypeScript, Tailwind), Vitest, ESLint, a .gitignore that ignores .env*, and
.env.example with placeholders for: COINGECKO_API_KEY, COINGECKO_API_BASE (pro), SOLANA_RPC_URL (devnet),
TREASURY_SECRET_KEY, TEST_USDC_MINT, OWED_PQ_SECRET_KEY, OWED_PQ_PUBLIC_KEY, NEXT_PUBLIC_SOLANA_CLUSTER=devnet.
Add a simple guard so any write action refuses to run if the RPC is not devnet.
Add a pre-commit check that blocks commits containing strings that look like API keys or secret keys.
Commit. Then explain to me in plain English what you set up and how to run it locally.
```

**Done when:** `npm run dev` shows a blank Owed page; `.env.local` exists locally and is git-ignored; first commit pushed.

---

## Day 1 — Monday Dec 7: data spike + go/no-go (the most important day)

**Goal:** prove the data we need exists, for real hacks, before building UI.
**Why it matters:** "CoinGecko data at work" and "no fabricated results".

**Prompt 1.1 — CoinGecko client**
```
Build lib/coingecko.ts: one client for the CoinGecko Pro API (key from env, header x-cg-pro-api-key),
with: in-memory + file cache (historical prices cached forever), exponential backoff on 429, and a call counter.
Before writing each method, check the exact endpoint path, params and plan in the CoinGecko Docs MCP.
Methods: historicalPrice(coinId, timestamp), marketChartRange(coinId, from, to), simplePrice(ids),
onchainTokenPrice(network, addresses), tokenPools(network, token), poolOhlcv(network, pool, timeframe, before),
poolTrades(network, pool), tokenInfo(network, token), topHolders(network, token), holdersChart(network, token),
walletBalances(address, evmNetworks), walletTransfers(network, address), walletTrades(network, address),
coinMarkets(ids). Write a tiny script scripts/probe-coingecko.ts that calls each one once with real inputs and
prints a short summary. Tell me which calls worked, which failed, and why.
```

**Prompt 1.2 — hack registry (real data only)**
```
Create lib/hacks/ with one JSON file per real hack and a schema (zod). Fields: id, name, chain, date (UTC),
total_loss_usd, loss_mode ("wallet_drain" | "protocol_snapshot"), recovery_token (mint, pools) if any,
recovery_progress (recovered_so_far_usd, pledged_not_paid_usd, source links), attacker_wallets
[{address, network, source_url}], protocol_token (CoinGecko id), sources [urls].
Start with Drift (April 1, 2026). For every field, find and cite a source. Specifically:
1) Confirm DFX's official mint address from Drift/Drift Foundation docs or posts (candidate:
   dfxQsZjikuu5DGXPgX7yEpRog74HT5cJgytT3i5iLtw). If you can't confirm it, mark it unverified and tell me.
2) Find attacker wallet addresses published by Drift or reputable investigators. Only include addresses with a
   source URL. If none are published, leave the list empty and tell me.
3) Then propose 2 more real 2026 hacks (prefer Solana-related) that have public loss figures and public attacker
   addresses. Show me the options with sources; don't add them until I pick.
Never invent an address, amount or date.
```

**Prompt 1.3 — feasibility report**
```
Using the probe script and the Drift registry entry, produce a short report:
- Can we value Drift's attacker wallets live via CoinGecko wallet balances? Show the number.
- Can we get DFX pools, price, liquidity, OHLCV and top holders? Show the numbers.
- Can we price assets at an exact past timestamp (e.g. SOL and USDC on 2026-04-01)? Show them.
- For a Solana wallet: what do CoinGecko wallet trades return? Confirm wallet balances/transfers do NOT support
  Solana and that we'll use Solana RPC for raw transfers.
End with GO / GO-WITH-CHANGES / NO-GO and why, in plain English.
```

**Done when:** probe script runs; Drift JSON has sources for every field; 1–2 more hacks chosen; GO decision.
**If NO-GO** (e.g. no attacker addresses anywhere): keep Drift with recovery-token + protocol data only, and drop the stolen-funds tracker for that hack (say so honestly in the UI).

---

## Day 2 — Tuesday Dec 8: the onchain core (riskiest first)

**Goal:** a claim token can be minted and sold atomically for test USDC on devnet.
**Why it matters:** "Solana integration" + "works end to end".

**Prompt 2.1 — devnet setup scripts**
```
Write scripts/setup-devnet.ts that: creates (or loads) the Owed treasury keypair from env, airdrops devnet SOL,
creates a "Test USDC" SPL mint (6 decimals) if TEST_USDC_MINT is empty, mints 100,000 test USDC to the treasury,
and prints the values I should paste into .env.local. Idempotent: safe to run twice. Explain each step to me.
```

**Prompt 2.2 — claim token**
```
Implement lib/solana/claimToken.ts: mint one NFT per claim to the claimant using Metaplex Core (check the current
Umi + mpl-core API first). Metadata: name "Owed Claim #<id>", attributes {hack_id, total_usd, passport_hash}.
If Metaplex Core gives trouble for more than ~1 hour, switch to a Token-2022 NFT (supply 1, decimals 0,
metadata extension) and tell me. Write a script that mints a test claim to my devnet wallet and prints the
explorer link.
```

**Prompt 2.3 — atomic sale**
```
Implement lib/solana/atomicSale.ts and an API route POST /api/claims/[id]/sell:
the server builds ONE transaction where (a) the claimant transfers the claim token to the treasury and
(b) the treasury transfers <bid> test USDC to the claimant (create the claimant's USDC token account if needed).
The server partially signs with the treasury key and returns the serialized tx; the client wallet signs and sends.
Guard: bid amount must match the stored bid for that claim (no client-side tampering), claim can be sold once,
devnet only. Write a script that runs the full sale between two of my devnet wallets and prints the explorer link.
Then explain the transaction to me in plain English.
```

**Done when:** I can see one devnet transaction on the explorer where an Owed Claim NFT moves one way and test USDC the other.

---

## Day 3 — Wednesday Dec 9: loss reconstruction + Claim Passport

**Goal:** turn a wallet + hack into a verified, priced loss.
**Why it matters:** the track lens — "are the numbers right?"

**Prompt 3.1 — loss engine**
```
Implement lib/loss/ with two modes:
1) protocol_snapshot (Drift): the verified loss comes from the protocol's published allocation. For Drift,
   1 DFX = 1 USDT of verified loss; read the wallet's DFX claim/receipt history via Solana RPC and CoinGecko wallet
   trades where useful. Cite which source each number came from.
2) wallet_drain: read the wallet's outgoing transfers in the hack window (Solana RPC; CoinGecko wallet transfers
   for EVM wallets), keep transfers to known attacker addresses from the registry, and price each asset at the
   transfer timestamp using lib/coingecko.ts (historical price, or onchain OHLCV for long-tail tokens).
Output a typed LossReport {assets[], total_usd, source_txs[], method, warnings[]}. Unit-test the pricing math.
If something can't be priced, put it in warnings — never guess a price.
```

**Prompt 3.2 — Claim Passport**
```
Implement lib/passport/: build the canonical Claim Passport JSON exactly as described in CLAUDE.md section 4
(sorted keys, stable number formatting), compute SHA-256, and store it. Add an API route that creates a passport
from a LossReport. Don't add the post-quantum signature yet (Day 6) but leave a clear field for it.
Unit-test that the same input always gives the same hash.
```

**Done when:** for a real Drift-affected wallet (or my own devnet test wallet set up to mirror the flow, clearly labelled), the app produces a LossReport and Passport with a source link for every number.

---

## Day 4 — Thursday Dec 10: Recovery Outlook + instant bid

**Goal:** answer "what is this claim worth?" transparently.
**Why it matters:** "CoinGecko data at work" + "risk visible".

**Prompt 4.1 — recovery outlook**
```
Implement lib/pricing/outlook.ts for a hack: stolen funds now (attacker wallet balances valued live via CoinGecko,
with per-wallet breakdown and last-movement time from transfers), recovery progress (from registry with sources),
protocol token health (price, market cap, drawdown since hack date via CoinGecko), and recovery-token market data
if any (price per $1 of claim, liquidity, 24h volume, top holders and holders trend).
Return every number with its source and timestamp.
```

**Prompt 4.2 — bid model + DEX exit comparison**
```
Implement lib/pricing/bid.ts exactly as the formula in CLAUDE.md section 4. Probabilities (p_pledges, p_funds,
risk_discount) are config values shown to the user as assumptions. Also compute dex_exit_value_usd: what selling
the claim's recovery-token amount (e.g. DFX) would return across the token's pools, using pool reserves/depth and
recent trades from CoinGecko (constant-product estimate per pool, split optimally across pools; label it as an
estimate). Cap the bid by treasury balance. Unit-test with fixed inputs. Then show me the numbers for a $10k,
$100k and $1M Drift claim and explain them in plain English.
```

**Done when:** for Drift, the app shows stolen funds valued live, a fair-value range, Owed's instant bid, and the DEX-exit comparison — every input with a source.

---

## Day 5 — Friday Dec 11: the victim flow, end to end in the UI

**Goal:** a judge can do the whole thing in the browser.
**Why it matters:** "works end to end" + "design and demo".

**Prompt 5.1 — UI**
```
Read DESIGN.md fully. First set up the design tokens (Tailwind config + CSS variables + Google Fonts) and the shared
components from DESIGN.md section 5 (Button, Card, Ticket, BigNumber, StatusPill, CoinGeckoAttribution, TxLink,
AddressMono). Show me a quick components page (/dev/components) before building screens.
Then build the pages in CLAUDE.md section 4 exactly as described in DESIGN.md section 6. Flow: Landing (pick hack) → Hack page (Recovery Outlook) → Connect wallet → Claim Passport
(assets table with price-at-hack and source links) → Instant bid card ("Owed pays you $X now" vs "Selling on DEX
gets ~$Y" vs "Holding: scenario range") → Accept → wallet signs → success screen with explorer link.
Add <CoinGeckoAttribution/> next to every CoinGecko number and "Not financial advice" on the bid card.
Show loading and error states honestly. Mobile-friendly. Explain to me how to click through it.
```

**Done when:** I can complete the full flow on devnet from a fresh browser without help.

---

## Day 6 — Saturday Dec 12: post-quantum Claim Passports (+ API key deadline)

**Me:** confirm the Analyst API key is claimed and working (form deadline **today 23:59 UTC**).

**Goal:** every passport is Falcon-512 signed, anchored on Solana, verifiable by anyone.
**Why it matters:** memorable, honest post-quantum angle: "claims last years; their proof should too."

**Prompt 6.1 — PQ signing + anchoring**
```
Using @noble/post-quantum, generate an Owed Falcon-512 keypair via a script (store secret in env, publish the
public key in /.well-known/owed-pq-key.json and the README). When a passport is created: sign
"owed:passport:v1:" + hash with Falcon-512, store the signature, and anchor "owed:passport:v1:<hash>" on devnet
with an SPL Memo transaction sent by the treasury; store the memo tx signature. If Falcon gives trouble, use
ML-DSA-44 from the same library and tell me. Unit-test sign→verify and tamper→fail.
```

**Prompt 6.2 — /verify page**
```
Build /verify/[id]: loads the passport JSON, recomputes the hash in the browser, verifies the Falcon signature in
the browser against the published public key, shows ✅/❌, links the memo transaction, and explains in one sentence
why we sign with a post-quantum scheme. Add a "tamper test" button that changes one digit and shows ❌.
Wording rule: "post-quantum signed Claim Passport" — never "quantum-safe app".
```

**Done when:** a passport shows ✅ on /verify, the memo tx is on the explorer, and the tamper test shows ❌.

---

## Day 7 — Sunday Dec 13: Blinks + buyer board

**Goal:** claims can be shared and bought from a link/post.
**Why it matters:** Judges list "Actions or Blinks" explicitly; strong demo moment.

**Prompt 7.1 — listing + board**
```
Let a claimant choose "List for sale" instead of the instant bid (set an ask price). Build /board listing claims
with hack, verified loss, ask, Owed's fair-value estimate and passport ✅ status. Buying uses the same atomic
pattern: buyer's test USDC → seller, claim token → buyer, one transaction.
```

**Prompt 7.2 — Blink**
```
Implement Solana Actions for a listed claim: GET /api/actions/claim/[id] returns title, image (render a simple
claim card), description (hack, verified loss, ask, "post-quantum signed passport") and a "Buy claim" action;
POST returns the atomic purchase transaction for the buyer's wallet. Add public/actions.json and the CORS
headers the spec requires. Check the current Solana Actions spec before coding. Give me a dial.to link to test it.
```

**Done when:** I open the dial.to link, connect the buyer wallet, and buy a listed claim successfully.

---

## Day 8 — Monday Dec 14: harden, document, deploy, real users, record

**Prompt 8.1 — hardening**
```
Go through the whole app as a judge would. Fix: errors, empty states, slow calls (add caching/prefetch for the
demo hacks), mobile layout, devnet guard, secrets scan of the whole git history. Run all tests. Give me a list of
anything still broken or faked — be honest.
```

**Prompt 8.2 — README (judges run it from this)**
```
Write README.md with: one-paragraph pitch; live link; 3-min video link placeholder; screenshots/GIFs (2–4);
"Quick start (judges)" with exact commands (clone, npm i, copy .env.example, run setup-devnet, npm run dev) and
two test-wallet instructions; "How CoinGecko API is used" (table: endpoint → what it powers → where in the UI);
"How Solana is used" (claim token, atomic sale tx, memo anchoring, Blinks, devnet); "Post-quantum Claim Passports"
(what it is, public key, how to verify, honest limits); "Data sources & attribution"; "Assumptions & limits"
(devnet, test USDC, bid model assumptions, not legal claim transfer, not financial advice); and
"Built during the hackathon" (what was built Dec 1–15). No real keys anywhere.
```

**Prompt 8.3 — deploy**
```
Deploy to Vercel with env vars set in the Vercel dashboard (walk me through it step by step). Verify the live
site works end to end on devnet. Give me the URL.
```

**Me:**
- Ask 2–3 real people who lost money in a hack (Superteam Ireland, Drift/DFX community) to try the live site for 5 minutes. Record a short quote or screen clip (with permission).
- Record the 3-minute video (script below). Post progress on X tagging @coingecko_api and @superteam.

---

## Day 9 — Tuesday Dec 15: buffer + submit (target 18:00 UTC)

- Final run-through on the live site from a fresh browser.
- Upload video (public link), check README links, check repo is public, check no secrets.
- Submit on the **Trading & Financial Markets** track page. One project, one track.

---

## 3-minute demo script

| Time | Scene |
|---|---|
| 0:00–0:20 | Hook: "Drift users lost $295M in April. Today they can redeem about a cent on the dollar — or wait years. Owed pays them today." |
| 0:20–0:55 | Pick Drift → Recovery Outlook: stolen funds in attacker wallets valued **live by CoinGecko**, recovery progress, DFX market. |
| 0:55–1:35 | Connect wallet → **Claim Passport**: each asset priced at the hack moment (CoinGecko), sources linked. |
| 1:35–2:05 | Instant bid: "Owed pays $X now" vs "Selling DFX on DEX gets ~$Y" (thin pools) → accept → **USDC arrives**, explorer link. |
| 2:05–2:25 | `/verify`: **post-quantum signed passport** ✅, tamper test ❌ — "claims last years; their proof should too." |
| 2:25–2:45 | **Blink**: a listed claim bought from a shared link. |
| 2:45–3:00 | Real user quote + vision: "Every hack creates sellers. Owed is the market for them." Data by CoinGecko. |

---

## Scope control

- **Must:** Day 1 data, Day 2 atomic sale, Day 3 passport, Day 4 bid, Day 5 UI, Day 8 README/deploy.
- **Should:** Day 6 post-quantum, Day 7 Blink + board.
- **Could (only if ahead):** recovery alerts when attacker wallets move; more hacks; a nicer claim-card image.
- **Won't (roadmap only):** legal claim transfer/KYC, mainnet, Vector-based post-quantum custody of claim tokens.

**If behind schedule:** cut in this order → buyer board → Blink → extra hacks. Never cut: real data, atomic sale, Claim Passport, README.

## Known risks and fallbacks

| Risk | Fallback |
|---|---|
| CoinGecko wallet balances/transfers don't support Solana | Solana RPC for raw Solana transfers; CoinGecko still prices everything; wallet endpoints used for EVM attacker wallets |
| No published attacker addresses for a hack | Show recovery progress + recovery-token market only, and say "attacker wallets not published" |
| DFX mint can't be confirmed as official | Mark "unverified" in UI or drop DFX market comparison |
| Metaplex Core trouble | Token-2022 NFT |
| Falcon library trouble | ML-DSA-44 (same library) |
| Blink unfurl on X not available | Demo via dial.to link |
| Running out of time | Scope cut order above |
