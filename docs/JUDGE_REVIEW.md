# Owed, judged as a Long Tail judge would (self-review, Dec 7 2026)

**How judging works.** No public scoring algorithm or AI rubric exists for Long Tail. I searched Superteam Earn,
CoinGecko and GitHub on Day 7 and again on Dec 7, and found nothing. Judges score submissions by hand on the
five criteria on the track page, through the track's lens:
*"are the numbers right, and is the risk handled?"* Projects with no working build, only token use of
CoinGecko, a reskinned template, leaked keys or fabricated results are dropped before scoring.

Scores are out of 10: **today** is what a judge would see if we submitted now, **after** is once the open items are done.

| Criterion | Today | After | Why |
|---|---|---|---|
| Usefulness | 8 | 9 | A real, specific user: hack victims holding a claim that pays years from now. The pitch borrows a proven traditional-finance market (bankruptcy-claims trading). Real-user quotes would lift it. |
| CoinGecko data at work | 7 | 9 | CoinGecko drives every number: loss priced at the hack minute, attacker wallets valued live, DEX depth sets the bid. Without the Analyst key the wallet endpoints and >365-day history show "unavailable", which loses points. |
| Execution | 6 | 9 | Runs end to end on devnet, with 112 tests and attack scripts. **Judges can't run it yet: no live URL.** That is the biggest single risk. |
| Solana integration | 9 | 9 | Claim NFTs (Metaplex Core), atomic two-signer sale, escrowed P2P buy, memo anchors, Actions/Blinks, wallet proofs. Hard to beat in this track. |
| Design & demo | 7 | 9 | Distinctive IOU-ticket look, sources on every number, mobile-friendly. Motion added today. **No video yet** (it is required). |

## What a sceptical judge will ask, and our answer
1. **"Why not just sell DFX on the DEX?"** For a big claim the DEX pools are thin; Owed shows *bid vs DEX exit*
   side by side, from CoinGecko pool data. Also, most hacks (Slope, Cetus) have no recovery token at all.
   → Make this the centrepiece of the video (beat 4 below).
2. **"Who funds the bid?"** Devnet pool today. The model is conservative (40% risk discount, capped by pool size) and
   every input is on screen. → Say it plainly in the video and README limits.
3. **"Is a claim legally transferable?"** Not claimed. The README says "not a legal transfer of claims". The product is
   the pricing + settlement rail; legal wrappers are future work. → Keep as is (honest).
4. **"Are the numbers right?"** Every number links to its source; the passport prices each asset at the hack minute;
   /verify lets anyone check it. → Show the tamper demo.
5. **"Is it secure?"** SECURITY.md + scripted attacks (e.g. passing an escrow tx off as a sale was found and fixed).

## Gaps found in this review and status
| Gap | Who | Status |
|---|---|---|
| No live URL | Shurik deploys on Vercel; I verify | Waiting |
| Analyst key not set (wallet endpoints, old history) | Shurik claims key; I verify | **Done** (key set Dec 9; wallet endpoints and 2022 history verified live) |
| No demo video | Shurik records from `docs/DEMO_SCRIPT.md` | Script ready |
| Unknown links showed the plain Next.js 404 | Me | **Fixed**: branded "VOID" ticket for unknown pages, claims and passports |
| Landing felt static | Me | **Fixed**: hero ticket tilts towards the pointer and floats, PAID stamp lands a beat late, receipt-tape ticker of real incidents, recovery bars fill in, sections fade in on scroll. All motion is off for users with "reduce motion" set. |
| CoinGecko endpoints built but unused (top holders, pool trades) | Me, after the key | Add DFX holder concentration once the key lets me test it live; never blind |
| Screenshots show the dev badge | Me, after deploy | Retake on the live site |
| No real users yet | Shurik | Ask 2–3 Drift victims (DMs / Drift Discord) to try it |

## Second pass (Dec 9): security audit, competitors, business model

**Competitors.** Of the track's 267 submissions, the public repos we found are screeners, LP planners, backtesters,
execution reports and AI research agents (mostly the track's example ideas). None is a claims marketplace. The best of
them share three habits we now match or must match: a **live URL at the top** (still waiting on our deploy), a
**headline finding with real numbers and a timestamp** (added: Owed bid vs DEX exit by claim size), and **one-command
tests** (CI added: type check, lint, 123 unit tests, secret scan on every push).

**Security audit, as an attacker.**
| Finding | Severity | Status |
|---|---|---|
| Fresh wallets could mint unlimited demo claims (each costs treasury devnet SOL) and drain the demo; the "daily payout cap" in SECURITY.md wasn't implemented | High (availability during judging) | **Fixed**: global UTC-day budgets for demo claims, real claims and instant sales, tested |
| `/confirm` trusted "the tx touched these accounts" rather than the money that moved | Medium | **Fixed**: requires the claimant's USDC to rise by exactly the stored bid; forgery attack in `scripts/sale-e2e.ts` |
| Ask prices like 619.20 rejected by float rounding | Low (bug) | **Fixed** + tests |
| Secrets in git history or the browser bundle | Checked | None: real key values appear 0 times in history and 0 times in `.next/static` |
| Dependencies | Checked | 15 moderate advisories in wallet-adapter transitive deps (uuid, etc.), no fix available, no critical |

**Numbers honesty.** For small Drift claims, selling DFX on the DEX beats Owed's bid; the offer screen now says so
("Honest tip"), and the README shows where Owed wins (claims above ~$100k, and incidents with no recovery token).

**Business model.** 0% for sellers, 2% buyer fee inside the atomic buy tx (verified before the escrow co-signs, e2e on
devnet), spread on pool purchases. See `docs/BUSINESS_MODEL.md`.

## Third pass (Dec 13): strict AI-judge scorecard

Scored against the 5 published criteria plus the track lens ("are the numbers right, and is the risk handled?").
Before → after this pass. "After" assumes the live site is configured and the video is recorded (both pending).

| Criterion | Before | After | What changed / what still caps it |
|---|---|---|---|
| Usefulness | 6 | 7.5 | Board is now a screener vs the live market; a live incident (Hylo, Dec 11) with victim registration. Capped by: devnet (no legal claim transfer yet), niche buyer base, no real-user quotes yet |
| CoinGecko data at work | 8 | 9 | +`top_holders` (concentration) and pool `trades` (24h flow); 11 endpoints incl. Analyst-only wallet + holder data; historical price at the hack minute |
| Execution | 4 | 9 | Live deploy existed without env vars/storage (pages loaded, flows would fail). After keys + Upstash + migration + live e2e: works from the README |
| Solana integration | 9 | 9 | Metaplex Core claim NFTs, two-signer atomic sale, escrow + Blinks, SPL Memo anchors, wallet-signed actions (now incl. loss registration). Escrow is a server key, not a program (stated) |
| Design & demo | 5 | 8.5 | Trader-first 3-min script (find → size → execute → manage); share cards per incident. Needs: the video, fresh screenshots |
| Track lens | 7 | 9 | Every listing vs live market; overpriced asks shown in red; concentration + flow risk; model value always labelled Estimate next to the market |

Found and fixed in this pass: demo listings priced 65–131% above market with no market comparison on the board;
CoinGecko client functions (`topHolders`, `poolTrades`) defined but unused; "1 days ago"; share URLs without a base.
Known, not fixed: Owed's model value (≈15¢ per $1 for Drift) is ~10× the DFX market. It's labelled an estimate and shown
with low/high scenarios, and the bid is capped by the market, but it rests on the stated assumption about stolen funds
still visible in attacker wallets. Victims can't list a claim when Owed's own bid rounds to $0 (tiny losses).

## Fourth pass (Dec 13): combined rubric (hackathon criteria + technical rubric + startup lens)

Rubric sources: the Long Tail listing (5 criteria + track lens); hackathon rubrics (working end to end, code quality and
architecture, documentation, originality "does a similar tool already exist?", impact); startup/VC frameworks (problem,
market, why now, traction, business model, GTM, moat, team); Colosseum guidance (evidence of real demand, simple and clear).

| Area | Score | Evidence | What would raise it |
|---|---|---|---|
| Track fit (find · size · execute · manage) | 9.5 | Screener vs live market; risk panel; atomic buy/Blink; Positions incl. treasury book | — |
| Numbers right, risk visible | 9.5 | Market vs model (market implies 0.6% of the outstanding money comes back for Drift; model 35%); concentration; 24h flow; stolen funds capped at the reported attacker take | — |
| CoinGecko data at work | 9 | 13 endpoints incl. Analyst-only wallet balances/transfers and top holders; historical price at the hack minute | — |
| Solana integration | 8.5 | Core NFTs, two-signer atomic sale, escrow, Actions/Blinks, Memo anchors, signed actions | Program-owned escrow (post-hackathon) |
| Code quality | 8.5 | TS with 0 `any`/0 ts-ignore, zod on every write route, 138 unit tests, CI, secret scan, attack scripts, architecture in README | Split the two ~480-line page files; shared client fetch helper |
| Design / accessibility | 8.5 | Consistent paper design, mobile checked, WCAG AA contrast on all light surfaces (fixed today), reduced-motion | — |
| Execution (live) | 4 → 9 | Local: works end to end; build passes. Live: needs keys + storage | Configure Vercel, live e2e, Blink on dial.to |
| Originality | 8.5 | No on-chain market for hack claims priced from live data (docs/COMPETITORS.md) | — |
| Market & why now | 8 | $3.4B stolen in 2025; FTX claims traded 8–13¢ → 57–73¢; recovery tokens now on Solana DEXes | — |
| Traction / demand | 3 | Mechanism live (wallet-signed loss registration), no real users yet | 3–5 real Hylo/Drift victims registering, or quotes |
| Business model / GTM | 7 | 2% buyer fee, pool spread; GTM doc | — |
| Team | 6 | Solo founder, crypto investor, Superteam Ireland | Founder's own "why" in one line (from the founder) |

## Fifth pass (Dec 13): what separates winners, applied to Owed

Sources: AI-judge write-ups (Devfolio "The Discerning Machine": the judge walks the repo and checks every README claim
against code with file:line citations; Cognizant multi-agent judging: repo tree, docs and a 3-minute video transcript,
code not executed; a DogFood 2026 post-mortem: committed proof and honest gaps raise trust), Colosseum's Breakout and
Cypherpunk winner lists (DeFi winners name one concrete mechanism), and CoinGecko's own 2025 hackathon (Most Useful,
Most Innovative, Community Love by X engagement; "working prototypes or demos").

| Winner signal | Before today | Done today | Still open |
|---|---|---|---|
| Every claim backed by code an AI can find | Claims in README, no file pointers; 2 claims too broad ("every USD number", "every route rate-limited") | `docs/EVIDENCE.md`: claim → file → check; README wording matches code; last 4 read routes rate-limited | — |
| Committed, checkable proof | Tests + CI | 5 devnet transactions confirmed on-chain and listed (two-signer sale, P2P buy with exactly 2% fee, mint, escrow, memo) | — |
| Runs from a clean clone | Not checked | Fresh clone, no keys: all pages 200 with live CoinGecko data; README fast path | — |
| Works live | Live app slow (CoinGecko retries could hang a page for minutes) | 12 s call budget + last-good-value fallback with original timestamp | **Vercel env vars + storage (founder)** |
| No hidden errors | Hydration error on /hack/hylo (nested form) | Fixed; all 8 main pages clean in dev | — |
| Numbers right, risk visible | Verdict said "exit near cost" while DEX exit < cost; claim page leaned on model value | Verdict follows the DEX exit; claim record shows mint facts only; finding re-run on today's market | — |
| Current screenshots | Dec 6 (old board) | Refreshed from a production build | — |
| One concrete mechanism | Yes: atomic two-signer claim sale priced market-vs-model | — | Say it in the first 10 s of the video |
| Real users / community | Register-your-loss live for Hylo | — | Founder: X posts, 2–3 real victims, video ≤3 min, fill `_VIDEO_URL_` |
