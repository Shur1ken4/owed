# CLAUDE.md — Owed (Long Tail hackathon build)

> Claude Code reads this file at the start of every session. Keep it at the repo root.
> The day-by-day plan with ready-to-paste prompts is in `BUILD_PLAN.md`.
> The visual design and UX spec (colours, fonts, components, every screen) is in `DESIGN.md` — follow it for all UI work.

---

## 1. What we are building

**Owed — hack claims, priced and traded on Solana.**

> **Pitch is trader-first (decided Dec 10, 2026, to fit the Trading track brief: "tools that help traders, LPs and
> treasuries find, size, execute and manage positions on Solana"; lens: "are the numbers right, and is the risk handled?").**
> Owed is a market for distressed hack claims. **Buy side (the track's user):** find (claims board), size (risk panel on
> every claim: live market value, model value, scenarios, break-even, DEX exit depth), execute (atomic buy, Blink, instant
> sale), manage (`/positions`: your book + Owed pool's treasury book, marked to the CoinGecko market). **Sell side:** hack
> victims, who prove and sell their loss (the flow below). Judge every feature by the track criteria first.

When a crypto protocol is hacked, victims are left holding a *claim*: a right to maybe get some money back, someday. Recovery can take years and pay pennies (Drift's April 2026 hack victims could redeem about 1 cent per dollar at launch of its recovery token; Bitfinex's 2016 recovery tokens were still being paid out a decade later). Most victims want money now. Investors are willing to buy claims at a discount and take the recovery risk. That market exists in traditional finance (bankruptcy claims trading: Xclaim, Figure Markets for FTX claims) but barely exists in DeFi.

**Owed is a marketplace where hack victims sell their claims, on Solana, with every number verified and priced by CoinGecko data.**

### Core user flow (victim)
1. **Prove your loss** — pick the hack, connect wallet. Owed rebuilds what was lost and prices each asset *at the moment of the hack* using CoinGecko historical prices → a **Claim Passport** (assets, amounts, USD value, source transactions).
2. **See what the claim is worth** — the **Recovery Outlook**: where the stolen funds are now and what they're worth (attacker wallets valued live via CoinGecko wallet endpoints), the protocol's recovery progress and health, and market comparables (e.g. recovery tokens' DEX prices and what you'd get selling them at your size).
3. **Sell in 60 seconds** — Owed makes an **instant bid** from its (devnet) USDC pool. Accept → one atomic Solana transaction: claim token goes to Owed, USDC goes to the victim.
4. **Or list it** — share a **"Sell my claim" Blink** on X; anyone can buy it from the post.

### The post-quantum feature (supporting, not the headline)
Claims can take years to pay out, so the proof of a claim must stay trustworthy for years. Every **Claim Passport is signed with Falcon-512** (the post-quantum scheme Solana's core teams chose) and its fingerprint is recorded on Solana. Anyone can verify it on our `/verify` page, even after today's signatures become forgeable.
- Say: "The Claim Passport is post-quantum signed."
- **Never** say "Owed is quantum-safe" — the claim token itself still uses Solana's normal signatures.

### Seeded real hacks (no fake data)
- **Drift (April 1, 2026, ~$295.4M)** — Solana. Victims received **DFX** recovery tokens (1 DFX = 1 USDT of verified loss). DFX trades on Meteora pools that CoinGecko/GeckoTerminal covers (token address seen as `dfxQsZjikuu5DGXPgX7yEpRog74HT5cJgytT3i5iLtw` — **verify against Drift's official docs before using**). Stolen funds were bridged to Ethereum; attacker wallets were reported holding ~107,165 ETH (Oct 2026). **Use only attacker addresses published by Drift or reputable investigators — cite the source in the data file.**
- 1–2 more real hacks with public loss data and public attacker addresses (to be chosen on Day 1).

---

## 2. About me (the founder) and how to work with me

- I'm **Aleksandr ("Shurik")**, a **non-technical founder**. I understand crypto deeply (6 years investing, Solana ecosystem, Superteam Ireland Student Rep) but **I'm not a developer**. I build solo with you, Claude Code.
- **Explain in plain English.** After each step, tell me in 2–4 sentences what you did, why, and how I can check it myself (a URL to open, a command to run, what I should see).
- **Small steps.** One feature at a time. Build → test → commit → explain. Don't write 1,000 lines before anything runs.
- **Ask me before:** adding a big new dependency, changing the architecture in this file, deleting files, anything touching mainnet, or anything that costs money.
- **Be honest.** If something is broken, half-done or faked, say so clearly. Never present mock data as real. Never claim a feature works until you've run it.
- **Verify before you code.** For any CoinGecko endpoint, check the exact path, params and plan via the CoinGecko Docs MCP first. For any Solana library, check the current API (they change often).
- **Prefer simple, proven tools** over clever ones. If there are two ways, pick the one with fewer moving parts and tell me the trade-off in one line.
- **I care about standing out** — polish the demo moments listed in section 6, but never at the cost of a working core.
- I'm in **Ireland (UTC in winter)**. Hackathon deadline is **Dec 15, 23:59 UTC** — that's 23:59 my time.

---

## 3. Hackathon facts and hard rules (from the official pages)

- **Hackathon:** Long Tail — a CoinGecko API Hackathon on Solana (Superteam Earn). https://superteam.fun/earn/hackathon/long-tail
- **Our track: Trading & Financial Markets.** https://superteam.fun/earn/listing/long-tail-trading-and-financial-markets-with-coingecko-data
  - Track brief: tools that help traders, LPs and treasuries find, size, execute and manage positions on Solana. "The numbers must be right and the risk visible."
  - **Track lens:** *are the numbers right, and is the risk handled?*
  - FAQ: **"Mainnet or devnet? Either. Paper trading is fine as well."** → we build on **devnet**.
- **Build window:** Dec 1–15, 2026. **Results:** Dec 22.
- **Free API key:** Analyst plan (500k calls, 500 RPM, exclusive endpoints incl. wallet endpoints, megafilter, WebSocket) — claim via the access form **by Dec 12, 23:59 UTC**: https://tally.so/r/4arjxO . Access ends Dec 31.

### What judges look for
1. **Usefulness** — a real problem for a specific user. Would someone use it next week?
2. **CoinGecko data at work** — the data drives the product, and it's used well.
3. **Execution** — works end to end; **a judge can run it from the README**.
4. **Solana integration** — onchain data, wallets, payments, programs, Actions or Blinks.
5. **Design and demo** — clear UX and a clear 3-minute story.

### Eligibility rules (do not break)
- Built during the hackathon. (If any Owed code existed before Dec 1, the README must describe exactly what was built from Dec 1.)
- One project, one track.
- **CoinGecko API data must be a core part of the product.** Other APIs are welcome.
- Must use Solana (onchain data, wallet connect, signing, payments or programs).
- **Never commit API keys. Leaked keys or fabricated results disqualify the entry.**

### Not considered for prizes
- Slides/mock-ups/concept video without a working build.
- Mentioning CoinGecko without meaningful API use.
- A template/Builder Kit recipe reskinned.
- Leaked API keys, **fabricated results**, or one project in several tracks.

### What to submit
- Live app/demo link · public GitHub repo · demo video ≤ 3 min (YouTube/Loom/X, public link).
- README with: setup steps, `.env.example` (no real keys), a **"How CoinGecko API is used"** section, a **"How Solana is used"** section, 2–4 screenshots/GIFs, and (if relevant) what was built from Dec 1.
- **CoinGecko data attributed wherever it is shown** — follow https://brand.coingecko.com/resources/attribution-guide (approved text such as "Data provided by CoinGecko" linked to coingecko.com, or the official logo with "Data powered by"); details in DESIGN.md section 3.5.
- Build in public: post progress on X tagging @coingecko_api and @superteam.

---

## 4. Architecture

```
owed/
  app/                      Next.js 14+ App Router (TypeScript, Tailwind)
    page.tsx                Landing: pick a hack
    hack/[id]/page.tsx      Recovery Outlook for a hack (stolen funds, progress, comparables)
    claim/new/page.tsx      Victim flow: connect wallet → Claim Passport → bid → sell
    claim/[id]/page.tsx     Claim detail (public), buy button, Blink link
    verify/[id]/page.tsx    Verify a Claim Passport's post-quantum signature in the browser
    board/page.tsx          Buyer board (listed claims)
    api/...                 Server routes (CoinGecko key + treasury key live ONLY on the server)
    api/actions/...         Solana Actions endpoints for Blinks
  lib/
    coingecko.ts            Single CoinGecko client: caching, retries, rate-limit handling
    hacks/                  Hack registry: one JSON per real hack, with sources
    loss/                   Loss reconstruction (wallet-drain mode + protocol-snapshot mode)
    pricing/                Recovery Outlook + instant-bid model (pure functions, unit-tested)
    passport/               Claim Passport builder, canonical JSON, Falcon-512 sign/verify
    solana/                 Claim token mint, atomic sale tx, memo anchoring, devnet USDC
  scripts/                  Seed/setup scripts (create devnet test USDC mint, fund treasury, etc.)
  public/actions.json       Blinks discovery file
  README.md  .env.example  CLAUDE.md  BUILD_PLAN.md
```

### Stack (confirm current APIs before using)
- **Next.js + TypeScript + Tailwind**, deploy on **Vercel**.
- **Solana:** `@solana/web3.js` (or `@solana/kit` if simpler), `@solana/wallet-adapter-*`, `@solana/spl-token`, SPL Memo program.
- **Claim token:** one NFT per claim. Preferred: **Metaplex Core** (via Umi). Fallback if it fights us: Token-2022 mint with supply 1, decimals 0, metadata extension.
- **Test money:** our own **devnet "test USDC" mint** created by a script (simpler and more reliable than faucets). Label it clearly as test USDC in the UI.
- **Post-quantum:** `@noble/post-quantum` → Falcon-512 (fallback ML-DSA-44 from the same library).
- **Blinks:** Solana Actions spec (GET metadata + POST returns a transaction), `actions.json`, test through dial.to.
- **Storage:** start with a simple file/SQLite store (or Vercel KV if deploying needs it). No heavy database.
- **AI tools:** CoinGecko MCP server + Docs MCP + Agent Skill (setup in BUILD_PLAN Day 0).

### Data sources
| Need | Source |
|---|---|
| Asset prices at hack time | CoinGecko historical (`/coins/{id}/market_chart/range`, `/coins/{id}/history`) and onchain OHLCV for long-tail tokens (`/onchain/networks/{network}/pools/{pool}/ohlcv/{timeframe}`) |
| Current prices | `/simple/price`, `/onchain/simple/networks/{network}/token_price/{addresses}` |
| Stolen funds now (attacker wallets, EVM **and Solana**) | CoinGecko wallet endpoints: `/onchain/wallets/{address}/balances?networks=eth,...` (Analyst plan; **Solana supported** — but one VM family per request: EVM list OR `solana`, else 400), `/onchain/networks/{network}/wallets/{address}/transfers` (Analyst; token transfers incl. Solana SPL; **native SOL/ETH transfers not supported yet**; max 30-day window) — checked docs.coingecko.com Dec 6 |
| Victim's Solana DEX trades | `/onchain/networks/solana/wallets/{address}/trades` |
| Victim's Solana plain transfers | SPL token transfers: CoinGecko wallet transfers (above). **Native SOL** transfers: Solana RPC. CoinGecko still prices everything. |
| Recovery token markets (e.g. DFX) | `/onchain/networks/solana/tokens/{address}/pools`, pool OHLCV, pool trades, `/tokens/{address}/info`, `/top_holders`, `/holders_chart` |
| Protocol health | `/coins/{id}` / `/coins/markets` for the protocol token (price, market cap, drawdown since hack) |

**Rule:** every USD number shown in the app must come from CoinGecko (and say so on screen). Solana RPC is only used for raw transfers and onchain actions.

### Instant-bid model (keep it simple, transparent, conservative)
```
verified_loss_usd        = from Claim Passport
expected_recovery_rate   = (recovered_so_far + p_pledges * pledged_not_paid
                            + p_funds * stolen_funds_value_now) / total_hack_loss
market_implied_rate      = recovery-token market price per $1 of claim (if a token exists, e.g. DFX)
fair_value_usd           = verified_loss_usd * blend(expected_recovery_rate, market_implied_rate)
instant_bid_usd          = fair_value_usd * (1 - risk_discount)   // e.g. 40% discount, capped by pool size
dex_exit_value_usd       = what selling the recovery token on DEX at this size would return (from pool depth)
```
Show every input on screen with its source. Show **Owed bid vs DEX exit value** side by side (for large claims, thin DEX pools make selling there costly — that's Owed's edge). All probabilities are user-visible assumptions, never presented as facts. Add "Not financial advice" wherever the bid appears.

### Atomic sale transaction (the core Solana action)
One transaction, two signers: the **victim** transfers the claim token to the Owed treasury; the **treasury** transfers test USDC to the victim. The server builds and partially signs with the treasury key; the victim signs in their wallet. Either both happen or neither does.

### Claim Passport (canonical, signed, anchored)
- Canonical JSON (sorted keys): `{version, hack_id, claimant_wallet, assets[{mint/symbol, amount, price_usd_at_hack, price_source, timestamp}], total_usd, source_txs[], created_at}`.
- `hash = SHA-256(canonical_json)` → sign with **Falcon-512** (Owed's PQ key) → store passport + signature.
- Anchor on devnet with an SPL Memo: `owed:passport:v1:<hash>`; store the memo tx signature in the passport record.
- Publish Owed's Falcon public key in the README and at `/.well-known/owed-pq-key.json`.
- `/verify/[id]` recomputes the hash and verifies the signature **in the browser**, and links the memo transaction.

---

## 5. Engineering rules

- **Secrets:** `.env.local` only, never committed. `.env.example` lists every variable with a placeholder. Add a pre-commit check (or at least a grep step) for anything that looks like a key. The CoinGecko key and treasury keypair are used **only server-side**.
- **Devnet only.** Hard-code a guard that refuses mainnet RPC for any write action.
- **CoinGecko client:** one module, in-memory + file cache (prices at fixed historical timestamps never change → cache forever), exponential backoff on 429, log every call count.
- **No fabricated results.** If data is missing, show "unavailable" — never invent numbers. A "demo wallet" is allowed only if it's a real devnet wallet we created, clearly labelled.
- **Tests:** unit tests for pricing and passport hashing/signing (Vitest). Test the atomic sale tx on devnet with a script before wiring the UI.
- **Commits:** small, frequent, clear messages. Push to GitHub daily.
- **Attribution:** a shared `<CoinGeckoAttribution/>` component next to every number sourced from CoinGecko.
  On-chain (DEX/pool/token) data is attributed to **GeckoTerminal** ("On-chain data provided by GeckoTerminal"), per the attribution guide.
- **Security:** follow `SECURITY.md` (threat model + required attack tests per feature). Attack each feature before wiring it to the UI.

---

## 6. Design in one paragraph (full spec: DESIGN.md)
"Night-time finance, with a wink": dark ink background (`#0E0C15`), mint `#3DF2A0` for money you receive, coral
`#FF6B8A` for money lost, amber `#FFB547` for estimates, violet `#A78BFA` as the Solana-flavoured secondary and
post-quantum colour. Space Grotesk for headings and big numbers, Inter for text, JetBrains Mono for addresses.
Claims look like **IOU tickets** with a perforated edge and a **PAID stamp**. Clear, calm, cheeky. No gradient washes,
no emoji, no copying Solana's logo or official gradient. Accessible and mobile-friendly.
**CoinGecko is shown proudly and correctly:** official logo + approved attribution text (never implying partnership),
and familiar CoinGecko-style data patterns drawn in Owed's look — token icons, % change pills, sparklines, GT Score,
security checks, holder distribution (DESIGN.md section 3.5).

## 7. Stand-out moments (polish these for the demo)
1. **"Get paid in 60 seconds"** — instant bid → accept → USDC arrives (show the explorer link).
2. **"Sell my claim" Blink** — buy a claim from a shared link/X post via dial.to.
3. **Live stolen-funds tracker** — real attacker wallets valued live by CoinGecko.
4. **Claim Passport** — every asset priced at the hack timestamp, with source links; **post-quantum signed**, verifiable on `/verify`.
5. **Owed bid vs DEX exit** — proof that selling a large recovery-token position on thin DEX pools loses money.
6. **Real users** — 2–3 real hack victims trying it (quotes/clips in the video).
